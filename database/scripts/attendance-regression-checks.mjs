import assert from 'node:assert/strict';
import { studentAttendanceReportQuery } from '../../src/lib/student-attendance-report-query.ts';
import { homeroomClassroomQuery, homeroomRosterQuery } from '../../src/lib/homeroom-roster-query.ts';

export async function checkAttendanceRegressions(connection) {
  await connection.beginTransaction();
  try {
    const insert = async (sql, values) => Number((await connection.execute(sql, values))[0].insertId);
    const [[yearRow]] = await connection.query('SELECT GREATEST(COALESCE(MAX(buddhist_year),2600),2600)+1 next_year FROM academic_years');
    const buddhistYear = Number(yearRow.next_year);
    const year = buddhistYear - 543;
    const start = `${year}-01-01`, end = `${year}-12-31`, date = `${year}-02-03`;
    const actor = await insert("INSERT INTO users(username,password_hash,firstname,lastname,role) VALUES(?,'test-only','Attendance','Regression','teacher')", [`attendance-${Date.now()}`]);
    const yearId = await insert('INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active) VALUES(?,?,?,?,0)', [buddhistYear, 'Regression', start, end]);
    const nextYearId = await insert('INSERT INTO academic_years(buddhist_year,name,starts_on,ends_on,is_active) VALUES(?,?,?,?,0)', [buddhistYear+1, 'Next regression', `${year+1}-01-01`, `${year+1}-12-31`]);
    const termId = await insert('INSERT INTO terms(academic_year_id,term_no,starts_on,ends_on,is_active) VALUES(?,1,?,?,0)', [yearId,start,end]);
    const classroom = await insert("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',1,'Regression 1')", [yearId]);
    const movedRoom = await insert("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.1',2,'Regression 2')", [yearId]);
    const nextRoom = await insert("INSERT INTO classrooms(academic_year_id,class_level,room,name) VALUES(?,'ม.2',1,'Next regression')", [nextYearId]);
    await connection.execute('INSERT INTO classroom_advisors(classroom_id,teacher_user_id) VALUES(?,?)', [classroom,actor]);
    const students=[];
    for(let index=0;index<4;index++) {
      const student=await insert("INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id) VALUES(?,'','Fixture','Student','ม.1',1,?)", [`r${Date.now().toString().slice(-10)}${index}`,actor]);
      students.push(student);
      await connection.execute("INSERT INTO student_enrollments(student_id,academic_year_id,classroom_id,student_number,status,enrolled_at) VALUES(?,?,?,?,'กำลังศึกษา',?)", [student,yearId,index===2?movedRoom:classroom,index+1,index===3?`${year}-03-01`:start]);
    }
    const session=await insert("INSERT INTO student_attendance_sessions(attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id,status) VALUES(?,?,?,?,?,'submitted')", [date,yearId,termId,classroom,actor]);
    for(let index=0;index<3;index++) await connection.execute('INSERT INTO student_attendance_records(session_id,student_id,status,recorded_by_teacher_id) VALUES(?,?,?,?)', [session,students[index],['มาเรียน','กิจกรรม','ขาด'][index],actor]);
    const draftDate=`${year}-02-04`;
    const draft=await insert("INSERT INTO student_attendance_sessions(attendance_date,academic_year_id,term_id,classroom_id,homeroom_teacher_id,status) VALUES(?,?,?,?,?,'draft')", [draftDate,yearId,termId,classroom,actor]);
    await connection.execute("INSERT INTO student_attendance_records(session_id,student_id,status,recorded_by_teacher_id) VALUES(?,?,'สาย',?)", [draft,students[0],actor]);
    const params={ classroomId:classroom,rangeStart:date,rangeEnd:draftDate,teacherUserId:actor };
    const [daily]=await connection.execute(studentAttendanceReportQuery('daily'),params);
    assert.equal(daily.length,3,'confirmed historical roster keeps the transferred pupil and excludes future joiners');
    assert.equal(daily.find(row=>Number(row.id)===students[2]).status,'ขาด');
    assert.equal(daily.reduce((sum,row)=>sum+Number(row.total_count),0),3);
    const [monthly]=await connection.execute(studentAttendanceReportQuery('monthly'),{...params,rangeStart:`${year}-02-01`,rangeEnd:`${year}-03-01`});
    assert.equal(monthly.length,3);
    assert.equal(monthly.reduce((sum,row)=>sum+Number(row.total_count),0),3,'draft records must not affect any output');
    assert.equal(monthly.reduce((sum,row)=>sum+Number(row.activity_count),0),1);
    const [draftRows]=await connection.execute(studentAttendanceReportQuery('daily'),{...params,rangeStart:draftDate,rangeEnd:`${year}-02-05`});
    assert.ok(draftRows.every(row=>row.status===null && Number(row.total_count)===0));
    const [editable]=await connection.execute(homeroomRosterQuery()+' FOR UPDATE',{classroomId:classroom,attendanceDate:date,today:`${year+1}-03-01`});
    assert.deepEqual(editable.map(row=>Number(row.id)).sort(),students.slice(0,3).sort(),'historical editor uses saved membership even in an inactive year');
    const [allowed]=await connection.execute(studentAttendanceReportQuery('daily',true),params);
    assert.equal(allowed.length,3);
    const [denied]=await connection.execute(studentAttendanceReportQuery('daily',true),{...params,teacherUserId:0});
    assert.equal(denied.length,0);
    const [wrongYear]=await connection.execute(studentAttendanceReportQuery('daily'),{...params,classroomId:nextRoom});
    assert.equal(wrongYear.length,0);
    const [[dates]]=await connection.execute(homeroomClassroomQuery(),{classroomId:classroom});
    assert.equal(dates.starts_on,start);
    assert.equal(dates.ends_on,end);
    assert.ok(date>=dates.starts_on && date<=dates.ends_on);
    await connection.execute('UPDATE student_enrollments SET student_number=9 WHERE student_id=? AND classroom_id=?', [students[0],classroom]);
    await connection.execute('INSERT INTO student_number_changes(student_id,academic_year_id,classroom_id,old_number,new_number,changed_at,actor_user_id,reason) VALUES(?,?,?,?,?,?,?,?)', [students[0],yearId,classroom,1,9,`${year}-02-05 12:00:00`,actor,'regression']);
    await connection.execute('UPDATE student_attendance_records SET student_number_at_check=2 WHERE session_id=? AND student_id=?', [session,students[1]]);
    await connection.execute('UPDATE student_enrollments SET student_number=10 WHERE student_id=? AND classroom_id=?', [students[1],classroom]);
    await connection.execute('INSERT INTO student_number_changes(student_id,academic_year_id,classroom_id,old_number,new_number,changed_at,actor_user_id,reason) VALUES(?,?,?,?,?,?,?,?)', [students[1],yearId,classroom,2,10,`${year}-02-05 12:00:00`,actor,'regression']);
    const [historicalNumbers]=await connection.execute(studentAttendanceReportQuery('daily'),params);
    assert.equal(Number(historicalNumbers.find(row=>Number(row.id)===students[0]).student_number),1,'legacy report uses number before later reorder');
    assert.equal(Number(historicalNumbers.find(row=>Number(row.id)===students[1]).student_number),2,'saved snapshot wins over latest enrollment');
    const [monthlyNumbers]=await connection.execute(studentAttendanceReportQuery('monthly'),{...params,rangeStart:`${year}-02-01`,rangeEnd:`${year}-03-01`});
    assert.equal(Number(monthlyNumbers.find(row=>Number(row.id)===students[0]).student_number),9,'monthly report uses month-end number');
    const [historicalEditor]=await connection.execute(homeroomRosterQuery()+' FOR UPDATE',{classroomId:classroom,attendanceDate:date,today:`${year+1}-03-01`});
    assert.equal(Number(historicalEditor.find(row=>Number(row.id)===students[0]).student_number),1);
    const unnumbered=await insert("INSERT INTO students(student_code,prefix,firstname,lastname,class_level,room,advisor_id) VALUES(?,'','Missing','Number','ม.1',1,?)", [`r${Date.now().toString().slice(-10)}N`,actor]);
    await connection.execute("INSERT INTO student_enrollments(student_id,academic_year_id,classroom_id,student_number,status,enrolled_at) VALUES(?,?,?,NULL,'กำลังศึกษา',?)", [unnumbered,yearId,classroom,start]);
    await connection.execute("INSERT INTO student_attendance_records(session_id,student_id,status,recorded_by_teacher_id) VALUES(?,?,'มาเรียน',?)", [session,unnumbered,actor]);
    await connection.execute('UPDATE student_enrollments SET student_number=11 WHERE student_id=?', [unnumbered]);
    await connection.execute('INSERT INTO student_number_changes(student_id,academic_year_id,classroom_id,old_number,new_number,changed_at,actor_user_id,reason) VALUES(?,?,?,?,?,?,?,?)', [unnumbered,yearId,classroom,null,11,`${year}-02-05 12:00:00`,actor,'regression']);
    const [oldMissingNumber]=await connection.execute(studentAttendanceReportQuery('daily'),params);
    assert.equal(oldMissingNumber.find(row=>Number(row.id)===unnumbered).student_number,null,'missing historical number must stay missing');
    console.log(JSON.stringify({attendanceRegressions:'passed',checks:['driver dates','transferred student','future enrollment','confirmed-only','inactive-year edit roster','teacher scope','academic-year boundary','historical student number']}));
  } finally {
    await connection.rollback();
  }
}

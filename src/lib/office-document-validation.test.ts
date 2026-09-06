import assert from "node:assert/strict";
import test from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { isWordBinary, isWordOpenXml } from "./office-document-validation.ts";

function zip(files: Record<string, string>) {
  const locals: Buffer[] = [], central: Buffer[] = []; let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), data = Buffer.from(text), compressed = deflateRawSync(data);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50); l.writeUInt16LE(20, 4); l.writeUInt16LE(8, 8); l.writeUInt32LE(crc32(data), 14); l.writeUInt32LE(compressed.length, 18); l.writeUInt32LE(data.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10); c.writeUInt32LE(crc32(data), 16); c.writeUInt32LE(compressed.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    locals.push(l, n, compressed); central.push(c, n); offset += l.length + n.length + compressed.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
const wordParts = {
  "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  "_rels/.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  "word/document.xml": '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p/></w:body></w:document>',
};
test("DOCX requires actual Word package parts and bounded readable content", () => {
  assert.equal(isWordOpenXml(zip(wordParts)), true);
  assert.equal(isWordOpenXml(zip({ "hello.txt": "not Word" })), false);
  assert.equal(isWordOpenXml(zip({ ...wordParts, "word/document.xml": "not XML" })), false);
  assert.equal(isWordOpenXml(zip({ ...wordParts, "../escape": "x" })), false);
  assert.equal(isWordOpenXml(zip({ ...wordParts, "word/vbaProject.bin": "macro" })), false);
  assert.equal(isWordOpenXml(zip({ ...wordParts, "word/document.xml": "x".repeat(9 * 1024 * 1024) })), false);
  const damaged = zip(wordParts); damaged[40] ^= 1; assert.equal(isWordOpenXml(damaged), false);
});

function binaryWord() {
  // CFB v3: directory sector 0, FAT sector 1, WordDocument 2..9, table 10..17.
  const b = Buffer.alloc(19 * 512), END = 0xfffffffe, FREE = 0xffffffff;
  Buffer.from("d0cf11e0a1b11ae1", "hex").copy(b); b.writeUInt16LE(3, 26); b.writeUInt16LE(0xfffe, 28); b.writeUInt16LE(9, 30); b.writeUInt16LE(6, 32); b.writeUInt32LE(1, 44); b.writeUInt32LE(4096, 56); b.writeUInt32LE(END, 60); b.writeUInt32LE(END, 68);
  b.fill(0xff, 76, 512); b.writeUInt32LE(1, 76);
  const fat = b.subarray(1024, 1536); fat.fill(0xff); fat.writeUInt32LE(END); fat.writeUInt32LE(0xfffffffd, 4);
  for (let i = 2; i <= 17; i++) fat.writeUInt32LE(i === 9 || i === 17 ? END : i + 1, i * 4);
  const entry = (id: number, name: string, type: number, start: number, size: number, right = FREE, child = FREE) => {
    const p = 512 + id * 128; Buffer.from(name + "\0", "utf16le").copy(b, p); b.writeUInt16LE((name.length + 1) * 2, p + 64); b[p + 66] = type; b[p + 67] = 1;
    b.writeUInt32LE(FREE, p + 68); b.writeUInt32LE(right, p + 72); b.writeUInt32LE(child, p + 76); b.writeUInt32LE(start, p + 116); b.writeBigUInt64LE(BigInt(size), p + 120);
  };
  entry(0, "Root Entry", 5, END, 0, FREE, 1); entry(1, "WordDocument", 2, 2, 4096, 2); entry(2, "0Table", 2, 10, 4096);
  b.writeUInt16LE(0xa5ec, 1536); b.writeUInt16LE(0xc1, 1538); return b;
}
test("DOC requires WordDocument FIB and table streams, rejects corrupt chains and encryption", () => {
  const valid = binaryWord(); assert.equal(isWordBinary(valid), true);
  const encrypted = Buffer.from(valid); encrypted.writeUInt16LE(0x100, 1546); assert.equal(isWordBinary(encrypted), false);
  const wrongType = Buffer.from(valid); wrongType.writeUInt16LE(0, 1536); assert.equal(isWordBinary(wrongType), false);
  const cyclic = Buffer.from(valid); cyclic.writeUInt32LE(2, 1024 + 8); assert.equal(isWordBinary(cyclic), false);
  assert.equal(isWordBinary(valid.subarray(0, 1024)), false);
});

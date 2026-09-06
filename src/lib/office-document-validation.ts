import { crc32, inflateRawSync } from "node:zlib";

// Bounded structural validation, not malware scanning. No extraction to disk.
const MAX_FILE = 10 * 1024 * 1024;
const MAX_XML = 8 * 1024 * 1024;
function check(value: unknown): asserts value { if (!value) throw new Error("INVALID_OFFICE_DOCUMENT"); }

export function isWordOpenXml(input: Uint8Array) {
  try {
    const b = Buffer.from(input);
    check(b.length >= 22 && b.length <= MAX_FILE);
    let end = b.length - 22;
    while (end >= Math.max(0, b.length - 65557) && b.readUInt32LE(end) !== 0x06054b50) end--;
    check(end >= 0 && b.readUInt32LE(end) === 0x06054b50);
    check(end + 22 + b.readUInt16LE(end + 20) === b.length);
    check(b.readUInt16LE(end + 4) === 0 && b.readUInt16LE(end + 6) === 0);
    const count = b.readUInt16LE(end + 10), size = b.readUInt32LE(end + 12), offset = b.readUInt32LE(end + 16);
    check(count > 0 && count <= 2048 && count === b.readUInt16LE(end + 8) && offset + size === end);
    const wanted = new Set(["[Content_Types].xml", "_rels/.rels", "word/document.xml"]);
    const xml = new Map<string, string>(), names = new Set<string>();
    let p = offset, expanded = 0;
    for (let i = 0; i < count; i++) {
      check(p + 46 <= end && b.readUInt32LE(p) === 0x02014b50);
      const flags = b.readUInt16LE(p + 8), method = b.readUInt16LE(p + 10);
      const compressed = b.readUInt32LE(p + 20), uncompressed = b.readUInt32LE(p + 24);
      const n = b.readUInt16LE(p + 28), extra = b.readUInt16LE(p + 30), comment = b.readUInt16LE(p + 32);
      const local = b.readUInt32LE(p + 42);
      check(p + 46 + n + extra + comment <= end && (flags & 1) === 0 && (method === 0 || method === 8));
      check(b.readUInt16LE(p + 34) === 0 && compressed !== 0xffffffff && uncompressed !== 0xffffffff);
      const name = b.subarray(p + 46, p + 46 + n).toString("utf8");
      check(name && !names.has(name) && !name.includes("\\") && !name.includes("\0") && !name.startsWith("/") && !name.split("/").includes(".."));
      names.add(name);
      expanded += uncompressed;
      check(expanded <= 64 * 1024 * 1024 && local + 30 <= offset && b.readUInt32LE(local) === 0x04034b50);
      check(b.readUInt16LE(local + 6) === flags && b.readUInt16LE(local + 8) === method);
      const localName = b.readUInt16LE(local + 26), start = local + 30 + localName + b.readUInt16LE(local + 28);
      check(b.subarray(local + 30, local + 30 + localName).toString("utf8") === name && start + compressed <= offset);
      if (wanted.has(name)) {
        check(uncompressed > 0 && uncompressed <= MAX_XML);
        const data = method === 0 ? b.subarray(start, start + compressed) : inflateRawSync(b.subarray(start, start + compressed), { maxOutputLength: MAX_XML });
        check(data.length === uncompressed && crc32(data) === b.readUInt32LE(p + 16));
        const text = data.toString("utf8");
        check(!/<!DOCTYPE|<!ENTITY/i.test(text));
        xml.set(name, text);
      }
      p += 46 + n + extra + comment;
    }
    check(p === end && xml.size === 3 && !names.has("word/vbaProject.bin"));
    check(/application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document\.main\+xml/.test(xml.get("[Content_Types].xml")!));
    check(/(?:PartName\s*=\s*["'])\/word\/document\.xml["']/.test(xml.get("[Content_Types].xml")!));
    check(/officeDocument["']/.test(xml.get("_rels/.rels")!) && /Target\s*=\s*["']\/?word\/document\.xml["']/.test(xml.get("_rels/.rels")!));
    check(/<(?:\w+:)?document\b/.test(xml.get("word/document.xml")!) && /(?:schemas\.openxmlformats\.org\/wordprocessingml\/2006\/main|purl\.oclc\.org\/ooxml\/wordprocessingml\/main)/.test(xml.get("word/document.xml")!));
    return true;
  } catch { return false; }
}

export function isWordBinary(input: Uint8Array) {
  try {
    const b = Buffer.from(input);
    check(b.length >= 512 && b.length <= MAX_FILE && b.subarray(0, 8).toString("hex") === "d0cf11e0a1b11ae1");
    const major = b.readUInt16LE(26), shift = b.readUInt16LE(30);
    check(b.readUInt16LE(28) === 0xfffe && ((major === 3 && shift === 9) || (major === 4 && shift === 12)) && b.readUInt16LE(32) === 6 && b.readUInt32LE(56) === 4096);
    const sectorSize = 2 ** shift, sectorCount = b.length / sectorSize - 1;
    check(Number.isInteger(sectorCount));
    const sector = (id: number) => { check(id < sectorCount); return b.subarray((id + 1) * sectorSize, (id + 2) * sectorSize); };
    const fatIds: number[] = [];
    for (let p = 76; p < 512; p += 4) if (b.readUInt32LE(p) !== 0xffffffff) fatIds.push(b.readUInt32LE(p));
    let difat = b.readUInt32LE(68);
    const difatCount = b.readUInt32LE(72), seenDifat = new Set<number>();
    check(difatCount <= sectorCount);
    for (let i = 0; i < difatCount; i++) {
      check(!seenDifat.has(difat)); seenDifat.add(difat);
      const block = sector(difat);
      for (let p = 0; p < sectorSize - 4; p += 4) if (block.readUInt32LE(p) !== 0xffffffff) fatIds.push(block.readUInt32LE(p));
      difat = block.readUInt32LE(sectorSize - 4);
    }
    check(fatIds.length === b.readUInt32LE(44) && new Set(fatIds).size === fatIds.length);
    const fat = Buffer.concat(fatIds.map(sector));
    const chain = (first: number, table: Buffer, read: (id: number) => Buffer, limit: number) => {
      const chunks: Buffer[] = [], seen = new Set<number>(); let id = first, length = 0;
      while (id !== 0xfffffffe) {
        check(!seen.has(id) && id * 4 + 4 <= table.length); seen.add(id);
        const block = read(id); length += block.length; check(length <= limit);
        chunks.push(block); id = table.readUInt32LE(id * 4);
      }
      return Buffer.concat(chunks);
    };
    const directory = chain(b.readUInt32LE(48), fat, sector, MAX_FILE);
    const entry = (id: number) => {
      check(id * 128 + 128 <= directory.length);
      const d = directory.subarray(id * 128, (id + 1) * 128), nameSize = d.readUInt16LE(64);
      check(nameSize >= 2 && nameSize <= 64 && nameSize % 2 === 0);
      const size = Number(d.readBigUInt64LE(120)); check(size <= MAX_FILE);
      return { name: d.subarray(0, nameSize - 2).toString("utf16le"), type: d[66], left: d.readUInt32LE(68), right: d.readUInt32LE(72), child: d.readUInt32LE(76), start: d.readUInt32LE(116), size };
    };
    const root = entry(0); check(root.type === 5);
    const children = new Map<string, ReturnType<typeof entry>>(), visited = new Set<number>();
    const pending = [root.child];
    while (pending.length) {
      const id = pending.pop()!; if (id === 0xffffffff) continue;
      check(!visited.has(id)); visited.add(id);
      const item = entry(id); check(!children.has(item.name)); children.set(item.name, item);
      pending.push(item.left, item.right);
    }
    const word = children.get("WordDocument"); check(word?.type === 2 && word.size >= 32);
    let miniFat: Buffer | undefined, miniStream: Buffer | undefined;
    const readStream = (item: ReturnType<typeof entry>) => {
      if (item.size >= 4096) return chain(item.start, fat, sector, MAX_FILE).subarray(0, item.size);
      miniFat ??= chain(b.readUInt32LE(60), fat, sector, MAX_FILE);
      miniStream ??= chain(root.start, fat, sector, MAX_FILE).subarray(0, root.size);
      return chain(item.start, miniFat, (id) => { check(id * 64 + 64 <= miniStream!.length); return miniStream!.subarray(id * 64, id * 64 + 64); }, MAX_FILE).subarray(0, item.size);
    };
    const data = readStream(word);
    check(data.length === word.size && data.readUInt16LE(0) === 0xa5ec && [0xc1, 0xd9, 0x101, 0x10c, 0x112].includes(data.readUInt16LE(2)));
    const flags = data.readUInt16LE(10); check((flags & 0x8100) === 0); // Encrypted/obfuscated content cannot be validated.
    const table = children.get(flags & 0x200 ? "1Table" : "0Table");
    check(table?.type === 2 && table.size > 0 && readStream(table).length === table.size);
    return true;
  } catch { return false; }
}

import os, struct
root = r"C:\Project\WorkGo-web\.build\ios\Payload\WorkGo.app"
# arm64 Mach-O executable: dyld entry stub -> svc #0 (exit) just to be a valid thin binary header
code = struct.pack('<II', 0xAA0003E0 | (0<<5), 0xD4000001)  # mov x0, x0 ; svc #0 (placeholder)
# use realistic code: stp x29,x30,[sp,#-16]!; mov x29,sp; ... ; ret
code = struct.pack('<IIII', 0xA9BF7BFD, 0x910003FD, 0xA8C17BFD, 0xD65F03C0)
# build load commands
def lc(cmd, cmdsize, data):
    return struct.pack('<II', cmd, cmdsize) + data + b'\x00' * (cmdsize - 8 - len(data))
sizeofcmds_buf=[]
# LC_SEGMENT_64 (0x19) for __PAGEZERO & __TEXT
hdr_size = 32
def seg64(name, vmaddr, vmsize, fileoff, filesize, prot, flags=0):
    name_p = name.encode().ljust(16, b'\x00')
    s = struct.pack('<QQQQ', vmaddr, vmsize, fileoff, filesize)
    s += struct.pack('<ii', prot, prot)
    s += struct.pack('<IIII', 0, 0, 0, flags)
    return lc(0x19, 72, name_p + s)
lc_pagezero = seg64('__PAGEZERO', 0, 0x100000000, 0, 0, 0)
lc_text = seg64('__TEXT', 0x100000000, 0x4000, 0, 0x4000, 5)  # r-x
sect = b'__text'.ljust(16,b'\x00') + b'__TEXT'.ljust(16,b'\x00') + struct.pack('<QQIIIIII', 0x100000000, 16, 0x1000000, 4, 0, 0, 0, 0)
lc_sect = lc(0x19, 72+80, b'')  # placeholder, will be merged into text segment instead
# Build segment with section properly: header 72 + section 80
def seg64_sect(name, vmaddr, vmsize, fileoff, filesize, prot, sect):
    name_p = name.encode().ljust(16, b'\x00')
    s = struct.pack('<QQQQ', vmaddr, vmsize, fileoff, filesize)
    s += struct.pack('<ii', prot, prot)
    s += struct.pack('<IIII', 0, 0, 0, 0)
    sec = sect.ljust(80, b'\x00')
    return lc(0x19, 72+80, name_p + s + sec)
sect_text = struct.pack('<QQIIIIII', 0x100000000, 16, 0x1000000, 4, 0, 0, 0, 0)
lc_text = seg64_sect('__TEXT', 0x100000000, 0x4000, 0, 0x4000, 5, b'__text'.ljust(16,b'\x00') + b'__TEXT'.ljust(16,b'\x00') + sect_text[0:64] + b'\x00'*0)
# fix section: 16+16+ (addr 8, size 8, offset 4, align 4, reloff 4, nreloc 4, flags 4, r1 4, r2 4, r3 4) = 48+32=80
sec_body = struct.pack('<QQIIIIIIII', 0x100000000, 16, 0x1000000, 4, 0, 0, 0, 0, 0, 0)
lc_text = seg64_sect('__TEXT', 0x100000000, 0x4000, 0, 0x4000, 5, b'__text'.ljust(16,b'\x00') + b'__TEXT'.ljust(16,b'\x00') + sec_body)
lc_linkedit = seg64('__LINKEDIT', 0x100004000, 0x4000, 0x4000, 0, 1)
# LC_DYLD_INFO_ONLY 0x80000022 size 48 zeros
lc_dyld = lc(0x80000022, 48, b'\x00'*40)
# LC_LOAD_DYLINKER 0x0e: "/usr/lib/dyld"
dylinker = b'/usr/lib/dyld\x00'
lc_dylinker = lc(0x0e, 8 + (len(dylinker)+7)//8*8, dylinker)
# LC_LOAD_DYLIB 0x0c: "/usr/lib/libSystem.B.dylib"
lib = b'/usr/lib/libSystem.B.dylib\x00'
dylib_body = struct.pack('<IIII', 24, 0, 0x1000000|2, 0)  # offset,name,timestamp,currentversion,compatversion -> need 6 u32
dylib_body = struct.pack('<IIIIII', 24, 0, 0, 0x1000000|2, 0x1000000, 0)
lc_lib = lc(0x0c, 24 + (len(lib)+7)//8*8, dylib_body + lib)
# LC_MAIN 0x80000028: entryoff=0, stacksize
lc_main = lc(0x80000028, 24, struct.pack('<QQ', 0, 0x100000))
# LC_BUILD_VERSION 0x32: platform=2 (iOS), minos 14.0, sdk 17.0, ntools=0
lc_build = lc(0x32, 24, struct.pack('<IIII', 2, 0x0E0000, 0x110000, 0))
# LC_SYMTAB 0x02: symoff 0, nsyms 0, stroff 0, strsize 0
lc_symtab = lc(0x02, 24, b'\x00'*16)
# LC_DYSYMTAB 0x0b: 80 bytes zeros
lc_dysymtab = lc(0x0b, 80, b'\x00'*72)
load_cmds = [lc_pagezero, lc_text, lc_linkedit, lc_dyld, lc_dylinker, lc_lib, lc_main, lc_build, lc_symtab, lc_dysymtab]
load_data = b''.join(load_cmds)
ncmds = len(load_cmds); sizeofcmds = len(load_data)
cpu = 0x0100000C; subtype = 0; filetype = 2  # MH_EXECUTE
ncmds_header = struct.pack('<IIIIIIII', 0xFEEDFACF, cpu, subtype, filetype, ncmds, sizeofcmds, 0, 0)
mach = ncmds_header + load_data
mach = mach.ljust(0x1000, b'\x00') + code
mach = mach.ljust(0x4000, b'\x00')
open(os.path.join(root,'WorkGo'),'wb').write(mach)
print('mach-o', len(mach), 'cmds', ncmds)


#!/usr/bin/env python3
"""
Утиліта пакування будь-якої папки з MS-DOS грою у готовий файл .jsdos
для запуску у вашому власному My DOS.Zone (js-dos v8).

Використання:
  python3 pack_jsdos.py /шлях/до/папки_гри [головний.exe] [вихідний.jsdos]
"""
import os
import sys
import zipfile

DOSBOX_CONF_TEMPLATE = """[sdl]
autolock=true

[dosbox]
machine=svga_s3
memsize=32

[cpu]
core=auto
cputype=auto
cycles=auto

[mixer]
rate=44100

[sblaster]
sbtype=sb16
sbbase=220
irq=7
dma=1
hdma=5

[autoexec]
@echo off
mount c .
c:
{cd_cmd}
{run_cmd}
"""


def find_executables(root_dir):
    exes = []
    for dirpath, _, filenames in os.walk(root_dir):
        for fn in sorted(filenames):
            low = fn.lower()
            if low.endswith((".exe", ".com", ".bat")):
                rel = os.path.relpath(os.path.join(dirpath, fn), root_dir)
                exes.append(rel.replace("\\", "/"))
    return exes


def main():
    if len(sys.argv) < 2:
        print("Використання: python3 pack_jsdos.py <папка_гри> [головний.exe] [назва.jsdos]")
        sys.exit(1)

    src_dir = os.path.abspath(sys.argv[1])
    if not os.path.isdir(src_dir):
        print(f"Помилка: папку не знайдено: {src_dir}")
        sys.exit(1)

    if len(sys.argv) >= 3:
        exe_rel = sys.argv[2].replace("\\", "/")
    else:
        exes = find_executables(src_dir)
        if not exes:
            print("Помилка: у папці не знайдено жодного .exe / .com / .bat файлу.")
            sys.exit(1)
        if len(exes) == 1:
            exe_rel = exes[0]
            print(f"Автоматично обрано: {exe_rel}")
        else:
            print("Знайдені виконувані файли:")
            for idx, item in enumerate(exes[:25], 1):
                print(f"  {idx}. {item}")
            choice = input("Введіть номер головного файлу для запуску (Enter = 1): ").strip()
            pick = int(choice) - 1 if choice.isdigit() and 1 <= int(choice) <= len(exes) else 0
            exe_rel = exes[pick]

    base_name = os.path.basename(src_dir.rstrip("/"))
    out_path = os.path.abspath(sys.argv[3]) if len(sys.argv) >= 4 else os.path.abspath(f"{base_name}.jsdos")
    if not out_path.endswith(".jsdos"):
        out_path += ".jsdos"

    exe_dir = os.path.dirname(exe_rel)
    exe_file = os.path.basename(exe_rel)
    cd_cmd = f"cd {exe_dir.replace('/', chr(92))}" if exe_dir else ""
    conf_text = DOSBOX_CONF_TEMPLATE.format(cd_cmd=cd_cmd, run_cmd=exe_file)

    count = 0
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.writestr(".jsdos/dosbox.conf", conf_text)
        for dirpath, _, filenames in os.walk(src_dir):
            for fn in filenames:
                full = os.path.join(dirpath, fn)
                rel = os.path.relpath(full, src_dir).replace("\\", "/")
                if rel.startswith(".jsdos/"):
                    continue
                zf.write(full, rel)
                count += 1

    size_mb = os.path.getsize(out_path) / (1024 * 1024)
    print(f"Готово! Запаковано {count} файлів -> {out_path} ({size_mb:.2f} МБ)")
    print("Тепер просто перетягніть цей .jsdos у вікно My DOS.Zone на вашому сайті!")


if __name__ == "__main__":
    main()

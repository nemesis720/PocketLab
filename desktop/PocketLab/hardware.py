"""GPU discovery is independent of the Python kernel and its installed packages."""
import csv
import io
import math
import os
from pathlib import Path
import shutil
import subprocess

FIELDS = 'index,name,uuid,driver_version,memory.used,memory.total,utilization.gpu,temperature.gpu'


def number(s, scale=1):
    try:
        v = float(s)
        if math.isfinite(v) and v >= 0:
            return round(v * scale, 2)
    except (TypeError, ValueError):
        pass
    return None


def parse_smi(text):
    rows = []
    for line in csv.reader(io.StringIO(text), skipinitialspace=True):
        if len(line) != 8 or not line[0].strip().isdigit():
            continue
        i, name, uid, driver, used, total, load, temp = (s.strip() for s in line)
        rows.append(dict(id=uid, index=int(i), vendor='NVIDIA', name=name, driver=driver,
                         used=number(used, 2**20), total=number(total, 2**20),
                         load=number(load), temp=number(temp)))
    return rows


def nvidia():
    candidates = []
    if os.name == 'nt':
        candidates.extend([Path(os.getenv('SystemRoot', r'C:\Windows'))/'System32/nvidia-smi.exe',
                           Path(os.getenv('ProgramFiles', r'C:\Program Files'))/'NVIDIA Corporation/NVSMI/nvidia-smi.exe'])
    exe = next((str(p) for p in candidates if p.is_file()), None) or shutil.which('nvidia-smi')
    if not exe:
        return []
    try:
        result = subprocess.check_output([exe, '--query-gpu='+FIELDS, '--format=csv,noheader,nounits'],
                     timeout=5, stderr=subprocess.DEVNULL, creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        return parse_smi(result.decode('utf-8','replace'))
    except (OSError, subprocess.SubprocessError):
        return []


def cuda_backend(devices):
    # Conservative selection. The worker's allocation and matmul are the final check.
    if not devices:
        return None
    try:
        version = int(devices[0]['driver'].split('.')[0])
    except (KeyError, ValueError, IndexError):
        return None
    if version >= 572:
        return 'cu128'
    if version >= 561:
        return 'cu126'
    return None

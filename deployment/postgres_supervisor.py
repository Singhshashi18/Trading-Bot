"""Detached monitor for this project's own PostgreSQL cluster only."""
import os
from pathlib import Path
import signal
import subprocess
import sys
import time
ROOT=Path(__file__).resolve().parents[1]
CLUSTER=ROOT/'deployment/postgres_cluster.py'
ENV={k:v for k,v in os.environ.items() if not k.startswith('SECRET_')}
running=True

def stop(*args):
    global running
    running=False
signal.signal(signal.SIGTERM,stop)
signal.signal(signal.SIGINT,stop)
try:
    while running:
        status=subprocess.run([sys.executable,str(CLUSTER),'status'],env=ENV,capture_output=True)
        if status.returncode:
            subprocess.run([sys.executable,str(CLUSTER),'start'],env=ENV,check=True)
        time.sleep(5)
finally:
    subprocess.run([sys.executable,str(CLUSTER),'stop'],env=ENV,check=False)

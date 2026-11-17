"""Create a project-private PostgreSQL dump; no passwords/connection URLs in logs."""
from datetime import datetime, timezone
import os
from pathlib import Path
import subprocess
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
from postgres_cluster import ROOT, BIN, SOCKET, ENV

def backup(database='deshann_trading'):
    if database not in ('deshann_trading','deshann_rehearsal'):
        raise ValueError('Refusing an unrelated database')
    folder=ROOT/'backups';folder.mkdir(exist_ok=True,mode=0o700)
    target=folder/(database+'-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'.dump')
    descriptor=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(descriptor,'wb') as f:
        subprocess.run([str(BIN/'pg_dump'),'-h',str(SOCKET),'-p','25432','-U','deshann_app','-d',database,
                        '-Fc','--no-owner','--no-acl'],env=ENV,stdout=f,check=True)
    print('Protected backup saved:',target.name)
    return target
if __name__=='__main__':backup(sys.argv[1] if len(sys.argv)>1 else 'deshann_trading')

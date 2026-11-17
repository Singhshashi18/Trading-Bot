"""Project-private PostgreSQL 16, Unix-socket peer auth; no password or TCP listener."""
import getpass
import pwd
import json
import os
from pathlib import Path
import subprocess
import sys
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
HOME = ROOT / '.postgres'
DATA = HOME / 'data'
# Unix socket filenames must fit Linux's 107-byte limit.
SOCKET = ROOT.parents[1] / '.pg' / 'run'
BIN = Path(os.environ.get('POSTGRES_BIN', '/usr/lib/postgresql/16/bin'))
ENV = {k:v for k,v in os.environ.items() if not k.startswith('SECRET_')}

def run(*args, **kw):
    return subprocess.run([str(a) for a in args], env=ENV, check=True, **kw)

def sql(statement):
    return run(BIN/'psql', '-h', SOCKET, '-p', '25432', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
               input=statement, text=True, capture_output=True)

def url(database='deshann_trading'):
    return f'postgresql+asyncpg://deshann_app@/{database}?host={quote(str(SOCKET), safe="")}&port=25432'

def main():
    action = sys.argv[1] if len(sys.argv)>1 else 'status'
    for folder in (HOME, SOCKET):
        folder.mkdir(parents=True, exist_ok=True);folder.chmod(0o700)
    if action == 'init':
        if not (DATA/'PG_VERSION').exists():
            run(BIN/'initdb', '-D', DATA, '--no-locale', '--encoding=UTF8', '--auth-local=peer', '--auth-host=reject',
                stdout=subprocess.DEVNULL)
            with (DATA/'postgresql.conf').open('a') as f:
                f.write(f"\nlisten_addresses = ''\nport = 25432\nunix_socket_directories = '{SOCKET}'\nunix_socket_permissions = 0700\nmax_connections = 30\nshared_buffers = '64MB'\n")
            with (DATA/'pg_hba.conf').open('r+') as f:
                old=f.read();f.seek(0);f.write('local all deshann_app peer map=deshann_local\n'+old);f.truncate()
            with (DATA/'pg_ident.conf').open('a') as f:
                f.write(f'\ndeshann_local {pwd.getpwuid(os.getuid()).pw_name} deshann_app\n')
        action='start'
    if action == 'start':
        with (DATA/'postgresql.conf').open('a') as f:
            f.write(f"\nunix_socket_directories = '{SOCKET}'\n")
        status = subprocess.run([str(BIN/'pg_ctl'),'-D',str(DATA),'status'],env=ENV,capture_output=True)
        if status.returncode:
            run(BIN/'pg_ctl', '-D', DATA, '-l', HOME/'postgres.log', '-w', 'start',stdout=subprocess.DEVNULL)
        sql("SELECT 'CREATE ROLE deshann_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE' WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='deshann_app')\\gexec\n")
        sql("SELECT 'CREATE DATABASE deshann_trading OWNER deshann_app' WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname='deshann_trading')\\gexec\n")
        (ROOT/'deployment/postgres.local.json').write_text(json.dumps({'database_url':url()},indent=2)+'\n')
        print('PostgreSQL ready: project-private Unix socket; TCP disabled; restricted app role.')
    elif action == 'stop':
        run(BIN/'pg_ctl','-D',DATA,'-m','fast','-w','stop')
    elif action == 'status':
        run(BIN/'pg_ctl','-D',DATA,'status')
    else:
        raise SystemExit('Use init, start, status or stop')
if __name__=='__main__':main()

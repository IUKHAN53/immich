"""Adds a throwaway API key and session for every user to the COPY database, and writes keys.json for check.py. Run from this folder."""
import hashlib, json, secrets, subprocess

PSQL = ["docker", "compose", "exec", "-T", "database", "psql", "-U", "postgres", "-d", "immich"]
rows = subprocess.run(PSQL + ["-At", "-c", 'select id, "isAdmin", status from "user" order by "createdAt"'], capture_output=True, text=True, check=True).stdout.split()
keys, sql = {}, []
for i, (uid, admin, status) in enumerate((r.split("|") for r in rows), 1):
    key, session = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    keys[f"user{i}"] = {"id": uid, "admin": admin == "t", "status": status, "token": key, "session": session}
    sql.append(f"insert into api_key(name, key, \"userId\", permissions) values ('realdb-test', '\\x{hashlib.sha256(key.encode()).hexdigest()}', '{uid}', '{{all}}');")
    sql.append(f"insert into session(token, \"userId\", \"deviceType\", \"deviceOS\") values ('\\x{hashlib.sha256(session.encode()).hexdigest()}', '{uid}', 'realdb-test', 'test');")
subprocess.run(PSQL + ["-q", "-c", "\n".join(sql)], check=True)
json.dump(keys, open("keys.json", "w"))
print(f"{len(keys)} users")

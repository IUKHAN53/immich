"""Checks for the in-house Immich image on a COPY of the live database (http://127.0.0.1:2285). No photo files exist here."""
import json, subprocess, sys, urllib.error, urllib.request

BASE = "http://127.0.0.1:2285/api"
KEYS = json.load(open("keys.json"))
results = []
SYNC_TYPES = ["AlbumsV2", "AlbumsV3", "AlbumUsersV1", "AlbumToAssetsV1", "AlbumAssetsV2", "AlbumAssetExifsV1", "AssetsV2", "AssetExifsV1", "AssetEditsV1",
              "AssetMetadataV1", "AssetOcrV1", "AuthUsersV1", "AuthUsersV2", "MemoriesV1", "MemoriesV2", "MemoryToAssetsV1", "MemoryToAssetsV2", "PartnersV1",
              "PartnerAssetsV2", "PartnerAssetExifsV1", "PartnerStacksV1", "StacksV1", "UsersV1", "PeopleV1", "AssetFacesV2", "AssetFacesV3", "UserMetadataV1"]


def call(method, path, key, body=None, headers=None, timeout=300):
    h = {"x-api-key": key, **(headers or {})}
    data = None
    if body is not None:
        data, h["Content-Type"] = json.dumps(body).encode(), "application/json"
    req = urllib.request.Request(BASE + path, data, h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            payload, status = r.read(), r.status
    except urllib.error.HTTPError as e:
        payload, status = e.read(), e.code
    try:
        return status, json.loads(payload)
    except ValueError:
        return status, payload


def db(sql):
    r = subprocess.run(["docker", "compose", "exec", "-T", "database", "psql", "-U", "postgres", "-d", "immich", "-At", "-c", sql], capture_output=True, text=True, check=True)
    return r.stdout.strip()


def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


admin = next(v for v in KEYS.values() if v["admin"])["token"]

# --- instance-wide
s, v = call("GET", "/server/about", admin)
check("server about", s == 200 and v.get("version", "").endswith("4.0.1"), f"{s} {v.get('version') if isinstance(v, dict) else ''}")
s, cfg = call("GET", "/system-config", admin)
gone = [k for k in ("library", "notifications", "templates", "newVersionCheck", "telemetry") if isinstance(cfg, dict) and k in cfg]
check("stored system settings load, removed sections absent", s == 200 and not gone and cfg["oauth"]["enabled"] is False and cfg["passwordLogin"]["enabled"] is True, f"{s} removed-present={gone}")
check("stored storage template kept", s == 200 and json.loads(db("select value->'storageTemplate' from system_metadata where key='system-config'")).items() <= cfg["storageTemplate"].items(), str(cfg.get("storageTemplate"))[:120] if s == 200 else "")
s, st = call("GET", "/server/statistics", admin)
n_img_vid = int(db("select count(*) from asset where \"deletedAt\" is null and visibility<>'hidden'"))
check("server statistics", s == 200 and len(st["usageByUser"]) == 4, f"{s} photos={st.get('photos')} videos={st.get('videos')} db-visible={n_img_vid}" if s == 200 else str(st)[:200])
s, us = call("GET", "/admin/users", admin)
check("admin user list", s == 200 and len(us) == 4, f"{s} {len(us) if isinstance(us, list) else us}")
s, q = call("GET", "/queues", admin)
names = sorted(x["name"] for x in q) if s == 200 else []
check("job queues listed, none for removed features", s == 200 and not {"library", "workflow"} & set(names), f"{s} {len(names)} queues")
s, vh = call("GET", "/server/version-history", admin)
check("version history", s == 200 and vh and vh[0]["version"].endswith("4.0.1"), f"{s} latest={vh[0]['version'] if s == 200 and vh else ''} entries={len(vh) if s == 200 else ''}")
s, ak = call("GET", "/api-keys", admin)
check("stored API keys load (incl. keys with old permission names)", s == 200 and len(ak) == int(db(f"select count(*) from api_key k join \"user\" u on u.id=k.\"userId\" where u.\"isAdmin\"")), f"{s} {len(ak) if isinstance(ak, list) else ak}")
for path in ("/server/features", "/server/config", "/server/media-types", "/server/storage", "/sessions", "/notifications", "/duplicates", "/search/explore", "/search/cities",
             "/search/suggestions?type=country", "/users", "/view/folder/unique-paths", "/tags", "/stacks", "/partners?direction=shared-by", "/partners?direction=shared-with",
             "/assets/statistics", "/system-config/defaults", "/system-config/storage-template-options", "/admin/maintenance/status", "/auth/status"):
    s, body = call("GET", path, admin)
    check(f"GET {path.split('?')[0]}", s == 200, f"{s} {len(body) if isinstance(body, (list, dict)) else ''}" + ("" if s == 200 else f" {str(body)[:200]}"))

# --- per user
for label, u in KEYS.items():
    k, uid = u["token"], u["id"]
    s, me = call("GET", "/users/me", k)
    check(f"{label}: profile", s == 200 and me["id"] == uid and "oauthId" in me and "license" in me, f"{s} admin={me.get('isAdmin')}" if s == 200 else str(me)[:200])
    s, pref = call("GET", "/users/me/preferences", k)
    check(f"{label}: preferences keep the fields the phone app reads", s == 200 and all(x in pref for x in ("purchase", "emailNotifications", "sharedLinks", "memories", "people", "tags", "folders", "ratings")), str(s))

    s, buckets = call("GET", "/timeline/buckets?visibility=timeline", k)
    want = int(db(f"select count(*) from asset where \"ownerId\"='{uid}' and \"deletedAt\" is null and visibility='timeline'"))
    got = sum(b["count"] for b in buckets) if s == 200 else -1
    check(f"{label}: timeline count matches database", s == 200 and got == want, f"{got} vs {want} in {len(buckets) if s == 200 else 0} months")
    if s == 200 and buckets:
        for b in (buckets[0], buckets[len(buckets) // 2], buckets[-1]):
            s2, tb = call("GET", f"/timeline/bucket?visibility=timeline&timeBucket={b['timeBucket']}", k)
            if not (s2 == 200 and len(tb.get("id", [])) == b["count"]):
                check(f"{label}: timeline month {b['timeBucket'][:7]}", False, f"{s2} {str(tb)[:200]}")
                break
        else:
            check(f"{label}: three timeline months load fully", True)
    for vis in ("archive", "locked"):
        s, bb = call("GET", f"/timeline/buckets?visibility={vis}", k)
        want = int(db(f"select count(*) from asset where \"ownerId\"='{uid}' and \"deletedAt\" is null and visibility='{vis}'"))
        # locked needs an elevated session, so only 'archive' is compared
        if vis == "archive":
            check(f"{label}: archive count matches database", s == 200 and sum(b["count"] for b in bb) == want, f"{s} {want}")

    s, albums = call("GET", "/albums", k)
    want = int(db(f"select count(*) from album a join album_user au on au.\"albumId\"=a.id where au.\"userId\"='{uid}' and a.\"deletedAt\" is null"))
    ok = s == 200 and len(albums) == want and all(a["hasSharedLink"] is False and a["isActivityEnabled"] is False for a in albums)
    check(f"{label}: album list matches database, links and comments reported off", ok, f"{len(albums) if s == 200 else s} vs {want}")
    bad = []
    for a in albums if s == 200 else []:
        s2, full = call("GET", f"/albums/{a['id']}", k)
        want_n = int(db(f"select count(*) from album_asset aa join asset x on x.id=aa.\"assetId\" where aa.\"albumId\"='{a['id']}' and x.\"deletedAt\" is null and x.visibility in ('archive','timeline')"))
        if not (s2 == 200 and full["assetCount"] == want_n and full["isActivityEnabled"] is False):
            bad.append((s2, full.get("assetCount") if isinstance(full, dict) else None, want_n))
    check(f"{label}: every album opens with the right photo count", not bad, f"{len(albums) if s == 200 else 0} albums" + (f" bad={bad[:3]}" if bad else ""))

    s, ppl = call("GET", "/people?withHidden=true&size=1000", k)
    want = int(db(f"select count(*) from person where \"ownerId\"='{uid}'"))
    check(f"{label}: people list", s == 200 and (ppl["total"] <= want), f"{ppl.get('total') if s == 200 else s} shown of {want} stored")
    if s == 200 and ppl["people"]:
        pid = ppl["people"][0]["id"]
        s2, ps = call("GET", f"/people/{pid}/statistics", k)
        s3, pa = call("POST", "/search/metadata", k, {"personIds": [pid], "size": 5})
        check(f"{label}: a person opens and their photos are found", s2 == 200 and s3 == 200 and ps["assets"] > 0 and bool(pa["assets"]["items"]), f"{s2}/{s3} photos={ps.get('assets') if s2 == 200 else ''}")

    s, mem = call("GET", "/memories", k)
    check(f"{label}: memories", s == 200, f"{s} {len(mem) if isinstance(mem, list) else str(mem)[:200]}")
    s, mk = call("GET", "/map/markers", k)
    want = int(db(f"select count(*) from asset a join asset_exif e on e.\"assetId\"=a.id where a.\"ownerId\"='{uid}' and a.\"deletedAt\" is null and a.visibility='timeline' and e.latitude is not null and e.longitude is not null"))
    check(f"{label}: map markers match database", s == 200 and len(mk) == want, f"{len(mk) if s == 200 else s} vs {want}")
    s, sr = call("POST", "/search/metadata", k, {"size": 100, "withExif": True, "withPeople": True, "withStacked": True})
    items = sr["assets"]["items"] if s == 200 else []
    check(f"{label}: search returns newest photos with details", s == 200 and (bool(items) or want == 0), f"{s} {len(items)}")
    bad = []
    ids = [x["id"] for x in items[:40]] + db(f"select id from asset where \"ownerId\"='{uid}' and \"deletedAt\" is null and (\"stackId\" is not null or \"livePhotoVideoId\" is not null or type='VIDEO' or \"isFavorite\") order by random() limit 20").split()
    for aid in ids:
        s2, a = call("GET", f"/assets/{aid}", k)
        if not (s2 == 200 and a["id"] == aid and a["isOffline"] is False and "libraryId" in a and "exifInfo" in a):
            bad.append((aid[:8], s2, str(a)[:120]))
    check(f"{label}: {len(ids)} photo and video detail pages load", not bad, str(bad[:2]) if bad else "")
    if ids:
        s2, faces = call("GET", f"/faces?id={ids[0]}", k)
        s3, ocr = call("GET", f"/assets/{ids[0]}/ocr", k)
        s4, md = call("GET", f"/assets/{ids[0]}/metadata", k)
        check(f"{label}: faces, text and metadata of a photo", s2 == 200 and s3 == 200 and s4 == 200, f"{s2}/{s3}/{s4}")
        s5, th = call("GET", f"/assets/{ids[0]}/thumbnail", k)
        check(f"{label}: missing photo file gives a clean error, not a crash", s5 in (404, 500) and isinstance(th, dict), f"{s5} {str(th)[:100]}")

    s, body = call("POST", "/sync/stream", "", {"types": SYNC_TYPES, "reset": True}, headers={"Accept": "application/jsonlines+json", "Authorization": "Bearer " + u["session"]}, timeout=900)
    kinds, n, activity_on, err = {}, 0, 0, None
    if s == 200 and isinstance(body, bytes):
        for line in body.splitlines():
            if not line.strip():
                continue
            try:
                row = json.loads(line)
            except ValueError as e:
                err = f"bad line: {line[:80]!r}"
                break
            t = row.get("type", "?")
            kinds[t] = kinds.get(t, 0) + 1
            n += 1
            if t in ("AlbumV2", "AlbumV3") and row["data"].get("isActivityEnabled") is not False:
                activity_on += 1
    else:
        err = f"{s} {str(body)[:200]}"
    want_assets = int(db(f"select count(*) from asset where \"ownerId\"='{uid}'"))
    got_assets = kinds.get("AssetV2", 0)
    check(f"{label}: full phone sync works, all own photos sent, comments off on every album", err is None and activity_on == 0 and (got_assets == want_assets) and "SyncCompleteV1" in kinds,
          err or f"{n} rows, {len(kinds)} kinds, photos {got_assets} vs {want_assets}, albums with comments on={activity_on}")
    print("      kinds:", ", ".join(f"{a}={b}" for a, b in sorted(kinds.items())))

for method, path in (("GET", "/shared-links"), ("GET", "/libraries"), ("GET", "/workflows"), ("GET", "/plugins"), ("GET", "/server/license"), ("GET", "/server/version-check"), ("GET", "/passkeys"), ("POST", "/oauth/authorize")):
    s, _ = call(method, path, admin, body={} if method == "POST" else None)
    check(f"removed endpoint is gone: {method} {path}", s == 404, str(s))
aid = db("select id from album limit 1")
s, _ = call("GET", f"/activities?albumId={aid}", admin)
check("removed endpoint is gone: GET /activities", s == 404, str(s))

print(f"\n{sum(results)}/{len(results)} passed")
sys.exit(0 if all(results) else 1)

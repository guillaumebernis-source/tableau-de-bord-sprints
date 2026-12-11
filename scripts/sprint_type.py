import json, sys, datetime as dt
from pathlib import Path

items = json.load(open(sys.argv[1]))
iterations = json.load(open(sys.argv[2]))
epics = json.load(open(sys.argv[3]))
out_dir = Path(sys.argv[4])
today = dt.date.fromisoformat(sys.argv[5])
SPRINT_COUNT = 10
SOURCE_CODE = Path(__file__).read_text()

ac_epics = {e["number"] for e in epics if "amélioration continue" in (e.get("title") or "").casefold()}

def classify(c):
    labels = {l["name"] for l in (c.get("labels") or {}).get("nodes", [])}
    itype = (c.get("issueType") or {}).get("name") or ""
    parent = (c.get("parent") or {}).get("number")
    if itype == "Security": return "securite"
    if "TECH" in labels: return "tech"
    if "Amelio Bizdev" in labels: return "amelio_bizdev"
    if parent in ac_epics: return "amelioration_continue"
    if itype in ("Feature", "Task"): return "roadmap"
    if itype == "Bug": return "bug"
    return "autre"

def end(i): return dt.date.fromisoformat(i["startDate"]) + dt.timedelta(days=i["duration"] - 1)
done = sorted([i for i in iterations["active"] + iterations["done"] if end(i) < today], key=lambda i: i["startDate"])[-SPRINT_COUNT:]
by_id = {i["id"]: i for i in done}

rows = []
for it in items:
    sp = it.get("sprint")
    if not sp or sp["iterationId"] not in by_id or it["type"] != "ISSUE": continue
    c = it["content"]
    labels = {l["name"] for l in (c.get("labels") or {}).get("nodes", [])}
    rows.append({"numero": c["number"], "titre": c["title"], "url": c["url"], "sprint": sp["title"],
                 "debut_sprint": sp["startDate"], "categorie": classify(c), "imprevu": int("INTRUSION" in labels)})

meta = [{"label": "sprint_type.py", "value": SOURCE_CODE, "type": "code", "lang": "python"},
        {"label": "Entrées", "value": "GitHub Project « Immersion Facilitée » (n°1) : tickets, type, labels, ticket parent et champ Sprint ; projet « IF Epics » (n°2) : epics dont le titre contient « amélioration continue »"},
        {"label": "Sprints", "value": f"Les {SPRINT_COUNT} derniers sprints terminés au {today.isoformat()} : {done[0]['title']} à {done[-1]['title']}"},
        {"label": "Classement", "value": "Une seule catégorie par ticket, dans cet ordre : type Security → sécurité ; label TECH → tech ; label Amelio Bizdev → amelio_bizdev ; parent = epic Amélioration continue → amelioration_continue ; type Feature ou Task → roadmap ; type Bug → bug ; sinon autre. Même règle que po-tools-IF/Agents/repartition_tickets_sprints.py"},
        {"label": "Epics Amélioration continue", "value": ", ".join(f"#{n}" for n in sorted(ac_epics))}]
json.dump({"rows": rows, "meta": meta}, open(out_dir / "sprint_type.json", "w"), ensure_ascii=False, indent=1)
from collections import Counter
cnt = Counter(r["categorie"] for r in rows); n = len(rows)
print(done[0]["title"], "→", done[-1]["title"], n, "tickets")
for k, v in cnt.most_common(): print(f"  {k}: {v} ({100*v/n:.1f}%) {v/len(done):.1f}/sprint")
print("  imprevus:", sum(r["imprevu"] for r in rows))

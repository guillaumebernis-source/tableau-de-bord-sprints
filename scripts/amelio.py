import json, sys, datetime as dt
from pathlib import Path

items = json.load(open(sys.argv[1]))
iterations = json.load(open(sys.argv[2]))
out_dir = Path(sys.argv[3])
today = dt.date.fromisoformat(sys.argv[4])
since = dt.date.fromisoformat(sys.argv[5])
SOURCE_CODE = Path(__file__).read_text()
LABEL = "Amelio Bizdev"

def labels(it): return [l["name"] for l in ((it.get("content") or {}).get("labels") or {}).get("nodes", [])]

amelio = [it for it in items if it["type"] == "ISSUE" and LABEL in labels(it)]
rows = []
for it in amelio:
    c = it["content"]; status = (it.get("status") or {}).get("name") or "Sans statut"
    closed = c.get("closedAt")
    done_since = status == "En production" and c["state"] == "CLOSED" and closed and closed[:10] >= since.isoformat()
    rows.append({"numero": c["number"], "titre": c["title"], "url": c["url"], "statut": status,
                 "etat": "Fermé" if c["state"] == "CLOSED" else "Ouvert",
                 "equipe": (it.get("team") or {}).get("name") or "Sans équipe",
                 "sprint": (it.get("sprint") or {}).get("title") or "Sans sprint",
                 "ferme_le": closed[:10] if closed else None, "fait_depuis_janvier": int(bool(done_since))})

def end(i): return dt.date.fromisoformat(i["startDate"]) + dt.timedelta(days=i["duration"] - 1)
sprints = sorted([i for i in iterations["active"] + iterations["done"]
                  if dt.date.fromisoformat(i["startDate"]) >= since and end(i) < today], key=lambda i: i["startDate"])
per_sprint = [{"sprint": s["title"], "debut": s["startDate"], "fin": end(s).isoformat(),
               "tickets_amelio": sum(1 for it in amelio if (it.get("sprint") or {}).get("iterationId") == s["id"])} for s in sprints]

meta = [{"label": "amelio.py", "value": SOURCE_CODE, "type": "code", "lang": "python"},
        {"label": "Entrées", "value": "GitHub Project « Immersion Facilitée » (n°1), lu avec gh api graphql : tickets portant le label Amelio Bizdev, leur statut, leur état et leur champ Sprint"}]
json.dump({"rows": rows, "meta": meta + [{"label": "Fait depuis janvier", "value": f"Statut « En production » et ticket fermé depuis le {since.isoformat()}"}]},
          open(out_dir / "amelio_tickets.json", "w"), ensure_ascii=False, indent=1)
json.dump({"rows": per_sprint, "meta": meta + [{"label": "Sprints", "value": f"Sprints commencés depuis le {since.isoformat()} et terminés au {today.isoformat()}. Un ticket compte dans le sprint indiqué dans son champ Sprint (le dernier, s'il a été reporté)."}]},
          open(out_dir / "amelio_sprints.json", "w"), ensure_ascii=False, indent=1)
print(len(rows), sum(r["fait_depuis_janvier"] for r in rows), len(per_sprint), sum(p["tickets_amelio"] for p in per_sprint) / len(per_sprint))

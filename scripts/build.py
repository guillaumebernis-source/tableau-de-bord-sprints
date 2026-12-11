import json, sys, datetime as dt
from pathlib import Path

items = json.load(open(sys.argv[1]))
timelines = json.load(open(sys.argv[2]))
iterations = json.load(open(sys.argv[3]))
out_dir = Path(sys.argv[4])
today = dt.date.fromisoformat(sys.argv[5])
SOURCE_CODE = Path(__file__).read_text()

DONE = {"En production", "Monitoring Déploiement"}
MID_SPRINT_LABELS = {"INTRUSION", "BONUS"}

def ts(s): return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))

def launch_cutoff(start):
    return dt.datetime.combine(start + dt.timedelta(days=1), dt.time(), dt.timezone.utc)

def history(number):
    return timelines.get(str(number), [])

def added_to_project_at(events):
    adds = [ts(e["createdAt"]) for e in events if e["__typename"] == "AddedToProjectV2Event" and e["project"]["number"] == 1]
    return min(adds) if adds else None

def mid_sprint_label_at(events, cutoff):
    times = [ts(e["createdAt"]) for e in events
             if e["__typename"] == "LabeledEvent" and e["label"]["name"] in MID_SPRINT_LABELS and ts(e["createdAt"]) >= cutoff]
    return min(times) if times else None

def done_at(events, status, status_updated_at):
    if status not in DONE: return None
    moves = [ts(e["createdAt"]) for e in events
             if e["__typename"] == "ProjectV2ItemStatusChangedEvent" and e["project"]["number"] == 1 and e["status"] in DONE and e["previousStatus"] not in DONE]
    if moves: return max(moves)
    return ts(status_updated_at) if status_updated_at else None

def ticket_rows(sprint):
    start = dt.date.fromisoformat(sprint["startDate"])
    cutoff = launch_cutoff(start)
    rows = []
    for it in items:
        if not it.get("sprint") or it["sprint"]["iterationId"] != sprint["id"] or it["type"] != "ISSUE": continue
        c = it["content"]; ev = history(c["number"])
        labels = [l["name"] for l in c["labels"]["nodes"]]
        added = added_to_project_at(ev) or ts(it["createdAt"])
        label_at = mid_sprint_label_at(ev, cutoff)
        at_launch = added < cutoff and label_at is None
        entered_day = start if at_launch else max((label_at or added).date(), start)
        status = (it.get("status") or {}).get("name") or "Sans statut"
        finished = done_at(ev, status, (it.get("status") or {}).get("updatedAt"))
        rows.append({
            "sprint": sprint["title"], "debut_sprint": sprint["startDate"],
            "fin_sprint": (start + dt.timedelta(days=sprint["duration"] - 1)).isoformat(), "numero": c["number"], "titre": c["title"], "url": c["url"],
            "statut": status, "equipe": (it.get("team") or {}).get("name") or "Sans équipe",
            "type": (c.get("issueType") or {}).get("name") or "Sans type",
            "intrusion": int("INTRUSION" in labels), "sprint_goal": int("Sprint Goal" in labels),
            "bonus": int("BONUS" in labels), "bug": int(((c.get("issueType") or {}).get("name") or "") == "Bug"),
            "marqueurs": ", ".join(l for l in ["Sprint Goal", "INTRUSION", "BONUS"] if l in labels),
            "fait": int(status in DONE), "au_lancement": int(at_launch),
            "entre_le": entered_day.isoformat(), "fait_le": finished.date().isoformat() if finished else None,
        })
    return rows

def burndown(sprint, rows):
    start = dt.date.fromisoformat(sprint["startDate"]); n = sprint["duration"]
    initial = sum(r["au_lancement"] for r in rows)
    out = []
    for d in range(n):
        day = start + dt.timedelta(days=d)
        iso = day.isoformat()
        ideal = round(initial * (1 - d / (n - 1)), 1)
        if day > today:
            out.append({"jour": iso, "perimetre": None, "faits": None, "restants": None, "ideal": ideal}); continue
        scope = sum(1 for r in rows if r["entre_le"] <= iso)
        done = sum(1 for r in rows if r["fait_le"] and r["fait_le"] <= iso)
        out.append({"jour": iso, "perimetre": scope, "faits": done, "restants": scope - done, "ideal": ideal})
    return out

def meta(inputs):
    return [{"label": "build.py", "value": SOURCE_CODE, "type": "code", "lang": "python"},
            {"label": "Entrées", "value": inputs},
            {"label": "Fait", "value": "Statut « En production » ou « Monitoring Déploiement »"},
            {"label": "Ajouté au lancement", "value": "Ticket déjà dans le projet à la fin du 1er jour du sprint et sans label INTRUSION ni BONUS posé après ce jour (l'historique GitHub ne date pas les changements de sprint)"}]

all_its = sorted(iterations["active"] + iterations["done"], key=lambda i: i["startDate"])
current = next(i for i in all_its if dt.date.fromisoformat(i["startDate"]) <= today < dt.date.fromisoformat(i["startDate"]) + dt.timedelta(days=i["duration"]))
past = [i for i in all_its if dt.date.fromisoformat(i["startDate"]) + dt.timedelta(days=i["duration"]) <= today][-5:]

src = "GitHub Project « Immersion Facilitée » (n°1), lu avec gh api graphql : items, champ Sprint, Status, Team, labels, type, et historique des tickets"
cur_rows = ticket_rows(current)
end = dt.date.fromisoformat(current["startDate"]) + dt.timedelta(days=current["duration"] - 1)
json.dump({"rows": cur_rows, "meta": meta(src) + [{"label": "Sprint", "value": f'{current["title"]} : {current["startDate"]} → {end.isoformat()}'}]},
          open(out_dir / "sprint_en_cours.json", "w"), ensure_ascii=False, indent=1)
json.dump({"rows": burndown(current, cur_rows), "meta": meta(src) + [{"label": "Périmètre", "value": "Tickets comptés à partir du jour où ils entrent dans le sprint (lancement, ajout au projet ou label INTRUSION/BONUS)"}]},
          open(out_dir / "burndown.json", "w"), ensure_ascii=False, indent=1)

hist = []
for sp in past:
    rows = ticket_rows(sp)
    for team in sorted({r["equipe"] for r in rows}):
        tr = [r for r in rows if r["equipe"] == team]
        hist.append({"sprint": sp["title"], "debut": sp["startDate"], "equipe": team, "tickets": len(tr),
                     "faits": sum(r["fait"] for r in tr), "au_lancement": sum(r["au_lancement"] for r in tr),
                     "ajoutes_en_cours": sum(1 - r["au_lancement"] for r in tr)})
json.dump({"rows": hist, "meta": meta(src) + [{"label": "Limite", "value": "Un ticket non terminé et reporté au sprint suivant porte le sprint suivant : il n'est compté que dans ce dernier"}]},
          open(out_dir / "historique.json", "w"), ensure_ascii=False, indent=1)
print(current["title"], len(cur_rows), [s["title"] for s in past])

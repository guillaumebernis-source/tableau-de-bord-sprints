#!/bin/bash
# Régénère les données du tableau de bord dans site/data/.
# Token GitHub : variable GITHUB_TOKEN (scopes repo + read:project), ou fichier .env à la racine.
set -e
cd "$(dirname "$0")"
D=$(date -u +%F)
python3 fetch.py
python3 timelines.py
python3 build.py items.json timelines.json iterations.json . "$D"
python3 amelio.py items.json iterations.json . "$D" 2026-01-01
python3 sprint_type.py items.json iterations.json epics.json . "$D"
mkdir -p ../site/data
mv sprint_en_cours.json burndown.json historique.json amelio_tickets.json amelio_sprints.json sprint_type.json ../site/data/
python3 -c "import json,datetime;json.dump({'updated_at':datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')},open('../site/data/meta.json','w'))"
rm -f items.json timelines.json iterations.json epics.json

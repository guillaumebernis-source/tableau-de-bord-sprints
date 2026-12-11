import json, datetime as dt, sys
sys.argv=[sys.argv[0]]
exec(open("fetch.py").read().split("d=gql(")[0])
today=dt.date.today()
iters=json.load(open("iterations.json")); all_its=sorted(iters["active"]+iters["done"],key=lambda i:i["startDate"])
end=lambda i: dt.date.fromisoformat(i["startDate"])+dt.timedelta(days=i["duration"])
cur=[i for i in all_its if dt.date.fromisoformat(i["startDate"])<=today<end(i)]
past=[i for i in all_its if end(i)<=today][-5:]
ids={i["id"] for i in cur+past}
print([i["title"] for i in cur],[i["title"] for i in past])
items=json.load(open("items.json"))
nums=sorted({it["content"]["number"] for it in items if it.get("sprint") and it["sprint"]["iterationId"] in ids and it["type"]=="ISSUE"})
print("issues",len(nums))
F="""timelineItems(first:100,itemTypes:[ADDED_TO_PROJECT_V2_EVENT,LABELED_EVENT,PROJECT_V2_ITEM_STATUS_CHANGED_EVENT]){nodes{__typename
 ... on AddedToProjectV2Event{createdAt project{number}}
 ... on LabeledEvent{createdAt label{name}}
 ... on ProjectV2ItemStatusChangedEvent{createdAt project{number} status previousStatus}}}"""
out={}
for k in range(0,len(nums),20):
    chunk=nums[k:k+20]
    q="query($o:String!){repository(owner:$o,name:\"immersion-facile\"){"+" ".join(f"i{n}:issue(number:{n}){{{F}}}" for n in chunk)+"}}"
    r=gql(q,{"o":ORG})["repository"]
    for n in chunk:
        out[str(n)]=(r.get(f"i{n}") or {}).get("timelineItems",{}).get("nodes",[])
json.dump(out,open("timelines.json","w"))
print("timelines",len(out), sum(len(v) for v in out.values()))

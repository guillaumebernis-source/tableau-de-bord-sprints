import json, os, sys, urllib.request, time
env = dict(os.environ)
_envfile = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env")
if os.path.exists(_envfile):
    for line in open(_envfile):
        line=line.strip()
        if "=" in line and not line.startswith("#"):
            k,v=line.split("=",1); env.setdefault(k, v.strip().strip('"').strip("'"))
TOKEN=env["GITHUB_TOKEN"]; ORG=env.get("GITHUB_ORG") or "Immersion-Facilitee"; NUM=int(env.get("GITHUB_PROJECT_NUMBER") or 1)
def gql(q, v=None):
    for a in range(4):
        req=urllib.request.Request("https://api.github.com/graphql", data=json.dumps({"query":q,"variables":v or {}}).encode(), headers={"Authorization":"bearer "+TOKEN,"Content-Type":"application/json"})
        try:
            r=json.load(urllib.request.urlopen(req, timeout=60))
        except Exception as e:
            time.sleep(3); continue
        if r.get("errors"): print("ERR", json.dumps(r["errors"])[:500], file=sys.stderr)
        if r.get("data"): return r["data"]
        time.sleep(3)
    raise SystemExit("gql failed")
d=gql("""query($o:String!,$n:Int!){organization(login:$o){projectV2(number:$n){id fields(first:40){nodes{... on ProjectV2IterationField{name configuration{iterations{id title startDate duration} completedIterations{id title startDate duration}}}}}}}}""",{"o":ORG,"n":NUM})
p=d["organization"]["projectV2"]
its=[f for f in p["fields"]["nodes"] if f and f.get("name")=="Sprint"][0]["configuration"]
json.dump({"active":its["iterations"],"done":its["completedIterations"]},open("iterations.json","w"))
items=[];cur=None
Q="""query($id:ID!,$c:String){node(id:$id){... on ProjectV2{items(first:100,after:$c){pageInfo{hasNextPage endCursor} nodes{type createdAt
 sprint:fieldValueByName(name:"Sprint"){... on ProjectV2ItemFieldIterationValue{iterationId title startDate}}
 status:fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{name updatedAt}}
 team:fieldValueByName(name:"Team"){... on ProjectV2ItemFieldSingleSelectValue{name}}
 content{... on Issue{number title url state closedAt parent{number} labels(first:50){nodes{name}} issueType{name}}}}}}}}"""
while True:
    r=gql(Q,{"id":p["id"],"c":cur})["node"]["items"]
    items+=r["nodes"]
    if not r["pageInfo"]["hasNextPage"]: break
    cur=r["pageInfo"]["endCursor"]
json.dump(items,open("items.json","w"))
print("items",len(items))

EPIC=int(env.get("GITHUB_EPIC_PROJECT_NUMBER") or 2)
epics=[];cur=None
QE="""query($o:String!,$n:Int!,$c:String){organization(login:$o){projectV2(number:$n){items(first:100,after:$c){pageInfo{hasNextPage endCursor} nodes{content{... on Issue{number title}}}}}}}"""
while True:
    r=gql(QE,{"o":ORG,"n":EPIC,"c":cur})["organization"]["projectV2"]["items"]
    epics+=[n["content"] for n in r["nodes"] if n.get("content") and n["content"].get("number")]
    if not r["pageInfo"]["hasNextPage"]: break
    cur=r["pageInfo"]["endCursor"]
json.dump(epics,open("epics.json","w"))
print("epics",len(epics))

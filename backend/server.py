#!/usr/bin/env python3
"""Support Ticket Triage Copilot backend — Python stdlib only.
Run: python3 backend/server.py  -> http://localhost:8791
API: GET /api/health, POST /api/triage {text,name?,queue?}, GET /api/evaluate
"""
import json, os, re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATEGORIES = {
 "billing": ("Billing","Billing",["invoice","charged","charge","refund","payment","paid","price","pricing","subscription","renewal","vat","receipt","card declined","double charged","billing","plan upgrade","discount","coupon"]),
 "account": ("Account & Access","Account Support",["login","log in","password","sign in","locked","two factor","2fa","verification code","account access","reset","sso","permission","invite","user role","cannot access","cant access","can't access"]),
 "bug": ("Bug / Outage","Engineering",["error","crash","broken","bug","not working","down","outage","500","fails","failed","freeze","blank page","loading forever","sync failed","data lost","deleted my","not saving"]),
 "howto": ("How-to","Customer Success",["how do i","how to","where is","where do i","can i","is it possible","guide","tutorial","export","import","set up","setup","configure","connect"]),
 "feature": ("Feature Request","Product",["feature request","please add","would love","wish","suggestion","roadmap","dark mode","integration with","support for","add support"]),
 "shipping": ("Shipping & Orders","Operations",["order","delivery","shipped","shipping","parcel","tracking","arrived","damaged","return","exchange","courier","address change"]),
}
ANGRY=["furious","angry","unacceptable","ridiculous","worst","terrible","cancel my","cancel everything","lawyer","legal action","chargeback","scam","fraud","disgusting","never again","third time","still waiting","no response","ignored"]
CRITICAL=["down for everyone","all users","entire team","whole company","production down","site is down","app is down","data lost","deleted my","security breach","hacked","unauthorized","cannot access","can't access","cant access","locked out"]
HIGH=["urgent","asap","immediately","blocked","cannot work","can't work","deadline today","charged twice","double charged","refund","locked","crash","not working","error","failed","damaged","angry","furious","unacceptable"]
LOW=["feature request","please add","would love","wish","suggestion","when you get a chance","no rush","minor","cosmetic","typo","dark mode"]
SLA={"P1":1,"P2":4,"P3":24,"P4":72}

def hits(t, words): return [w for w in words if w in t]
def triage(text, name=None, queue=None):
    t = " ".join(str(text or "").lower().split())
    if not t: raise ValueError("Ticket text is empty")
    scores={}; best="howto"; best_score=-1
    for key,(label,team,kws) in CATEGORIES.items():
        score=sum(2 if " " in k else 1 for k in hits(t,kws)); scores[key]=score
        if score>best_score: best,best_score=key,score
    if best_score==0: best="howto"
    crit,high,low,angry=hits(t,CRITICAL),hits(t,HIGH),hits(t,LOW),hits(t,ANGRY)
    if crit: level="P1"
    elif len(angry)>=2 or len(high)>=2: level="P2"
    elif best=="feature" or low: level="P4"
    elif len(high)==1: level="P2"
    else: level="P3"
    if best=="feature" and level!="P1": level="P4"
    angry_flag=len(angry)*2+len(re.findall(r"\b[A-Z]{4,}\b",str(text)))+max(0,str(text).count("!")-1)>=2
    label,team,_=CATEGORIES[best]
    return {"category":best,"categoryLabel":label,"team":team,"scores":scores,
            "urgency":level,"slaHours":SLA[level],"angry":angry_flag,
            "escalate": level=="P1" or angry_flag or (level=="P2" and best=="billing"),
            "timeSavedMinutes":4.5}

def evaluate():
    data=json.loads((ROOT/"data"/"labeled-tickets.json").read_text())
    cat=sum(triage(d["text"])["category"]==d["category"] for d in data)
    urg=sum(triage(d["text"])["urgency"]==d["urgency"] for d in data)
    return {"n":len(data),"categoryAccuracy":round(100*cat/len(data),1),
            "urgencyAccuracy":round(100*urg/len(data),1)}

class H(BaseHTTPRequestHandler):
    def _json(self,obj,code=200):
        body=json.dumps(obj).encode(); self.send_response(code)
        self.send_header("Content-Type","application/json"); self.send_header("Content-Length",str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        if self.path=="/api/health": return self._json({"ok":True,"service":"support-ticket-triage"})
        if self.path=="/api/evaluate": return self._json(evaluate())
        path = ROOT/("index.html" if self.path in ("/","") else self.path.lstrip("/").split("?")[0])
        if path.is_file() and ROOT in path.resolve().parents:
            body=path.read_bytes(); self.send_response(200)
            self.send_header("Content-Type","text/html" if path.suffix==".html" else "text/javascript")
            self.send_header("Content-Length",str(len(body))); self.end_headers(); self.wfile.write(body)
        else: self._json({"error":"not found"},404)
    def do_POST(self):
        if self.path!="/api/triage": return self._json({"error":"not found"},404)
        try:
            payload=json.loads(self.rfile.read(int(self.headers.get("Content-Length",0))) or b"{}")
            self._json(triage(payload.get("text",""),payload.get("name"),payload.get("queue")))
        except Exception as e: self._json({"error":str(e)},400)
    def log_message(self,*a): pass

if __name__=="__main__":
    port=int(os.environ.get("PORT","8791")); print(f"http://localhost:{port}")
    ThreadingHTTPServer(("127.0.0.1",port),H).serve_forever()

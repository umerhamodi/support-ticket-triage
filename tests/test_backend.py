import sys; sys.path.insert(0,"backend")
from server import triage, evaluate
assert triage("charged twice refund subscription")["category"]=="billing"
assert triage("down for everyone entire team")["urgency"]=="P1"
ev=evaluate(); assert ev["n"]==20 and ev["categoryAccuracy"]>=90
try: triage(""); assert False
except ValueError: pass
print("Python tests passed",ev)

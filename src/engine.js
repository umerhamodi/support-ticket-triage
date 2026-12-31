// Support Ticket Triage Copilot engine — pure, testable, no network.
(function (global) {
  "use strict";
  var CATEGORIES = {
    billing: { label: "Billing", team: "Billing", keywords: ["invoice","charged","charge","refund","payment","paid","price","pricing","subscription","renewal","vat","receipt","card declined","double charged","billing","plan upgrade","discount","coupon"] },
    account: { label: "Account & Access", team: "Account Support", keywords: ["login","log in","password","sign in","locked","two factor","2fa","verification code","account access","reset","sso","permission","invite","user role","cannot access","cant access","can't access"] },
    bug: { label: "Bug / Outage", team: "Engineering", keywords: ["error","crash","broken","bug","not working","down","outage","500","fails","failed","freeze","blank page","loading forever","sync failed","data lost","deleted my","not saving"] },
    howto: { label: "How-to", team: "Customer Success", keywords: ["how do i","how to","where is","where do i","can i","is it possible","guide","tutorial","export","import","set up","setup","configure","connect"] },
    feature: { label: "Feature Request", team: "Product", keywords: ["feature request","please add","would love","wish","suggestion","roadmap","dark mode","integration with","support for","add support"] },
    shipping: { label: "Shipping & Orders", team: "Operations", keywords: ["order","delivery","shipped","shipping","parcel","tracking","arrived","damaged","return","exchange","courier","address change"] }
  };
  var URGENCY = {
    P1: { label: "P1 Critical", slaHours: 1 },
    P2: { label: "P2 High", slaHours: 4 },
    P3: { label: "P3 Normal", slaHours: 24 },
    P4: { label: "P4 Low", slaHours: 72 }
  };
  var ANGRY = ["furious","angry","unacceptable","ridiculous","worst","terrible","cancel my","cancel everything","lawyer","legal action","chargeback","scam","fraud","disgusting","never again","third time","still waiting","no response","ignored"];
  var CRITICAL = ["down for everyone","all users","entire team","whole company","production down","site is down","app is down","data lost","deleted my","security breach","hacked","unauthorized","cannot access","can't access","cant access","locked out","payment failed for all"];
  var HIGH = ["urgent","asap","immediately","blocked","cannot work","can't work","deadline today","charged twice","double charged","refund","locked","crash","not working","error","failed","damaged","angry","furious","unacceptable"];
  var LOW = ["feature request","please add","would love","wish","suggestion","when you get a chance","no rush","minor","cosmetic","typo","dark mode"];

  function norm(s){ return String(s||"").toLowerCase().replace(/\s+/g," ").trim(); }
  function tokens(s){ return norm(s).replace(/[^a-z0-9 ]/g," ").split(" ").filter(function(w){return w.length>2;}); }
  function hits(text, list){ var out=[]; list.forEach(function(k){ if(text.indexOf(k)!==-1) out.push(k); }); return out; }

  function classify(text){
    var t = norm(text), scores = {}, best = "howto", bestScore = -1;
    Object.keys(CATEGORIES).forEach(function(key){
      var h = hits(t, CATEGORIES[key].keywords);
      // longer phrases weigh more
      var score = h.reduce(function(a,k){ return a + (k.indexOf(" ")!==-1 ? 2 : 1); }, 0);
      scores[key] = score;
      if(score > bestScore){ bestScore = score; best = key; }
    });
    if(bestScore === 0) best = "howto";
    var total = Object.keys(scores).reduce(function(a,k){return a+scores[k];},0);
    var confidence = total ? Math.round(100 * bestScore / total) : 40;
    return { category: best, label: CATEGORIES[best].label, team: CATEGORIES[best].team, scores: scores, confidence: Math.max(40, Math.min(98, confidence)) };
  }

  function urgency(text, category){
    var t = norm(text);
    var crit = hits(t, CRITICAL), high = hits(t, HIGH), low = hits(t, LOW), angry = hits(t, ANGRY);
    var level;
    if(crit.length) level = "P1";
    else if(angry.length >= 2 || high.length >= 2) level = "P2";
    else if(category === "feature" || low.length) level = "P4";
    else if(high.length === 1) level = "P2";
    else level = "P3";
    if(category === "feature" && level !== "P1") level = "P4";
    return { level: level, label: URGENCY[level].label, slaHours: URGENCY[level].slaHours,
             signals: { critical: crit, high: high, low: low, angry: angry } };
  }

  function sentiment(text){
    var a = hits(norm(text), ANGRY);
    var caps = (String(text||"").match(/\b[A-Z]{4,}\b/g) || []).length;
    var bangs = (String(text||"").match(/!/g) || []).length;
    var score = a.length * 2 + caps + Math.max(0, bangs - 1);
    return { angry: score >= 2, score: score, signals: a };
  }

  function similarity(a, b){
    var A = {}, B = {}, inter = 0, union = 0;
    tokens(a).forEach(function(w){ A[w]=1; }); tokens(b).forEach(function(w){ B[w]=1; });
    Object.keys(A).forEach(function(w){ union++; if(B[w]) inter++; });
    Object.keys(B).forEach(function(w){ if(!A[w]) union++; });
    return union ? inter / union : 0;
  }

  function findDuplicate(text, queue){
    var best = null;
    (queue || []).forEach(function(q){
      var s = similarity(text, q.text || q.subject || "");
      if(!best || s > best.similarity) best = { id: q.id, similarity: Math.round(s*100)/100 };
    });
    if(best && best.similarity >= 0.45) return best;
    return null;
  }

  var REPLIES = {
    billing: "Thanks for flagging this. I have pulled up your billing record and I am checking the charge now. If it is a duplicate or an error, we will refund it to your original payment method and confirm here with the reference.",
    account: "Sorry you are locked out. I have started an account recovery check on our side. Please try the password reset link once more, and tell me the exact message you see if it still fails, so I can escalate with that detail.",
    bug: "Thanks for reporting this, and sorry for the disruption. I have logged it with Engineering with your description attached. I will update this ticket as soon as we confirm the cause and the fix timeline.",
    howto: "Happy to help. Based on what you described, the steps are in Settings, and I have written them out below in order. If any step looks different on your screen, send a screenshot and I will adjust.",
    feature: "Thanks for the suggestion. I have added it to the product feedback log with your use case attached, so the team sees the problem behind the request, not just the feature name.",
    shipping: "Thanks for checking in. I am tracing your order with the courier now and will confirm the latest status and delivery date here. If it arrived damaged, a photo will let me start a replacement right away."
  };

  function draftReply(result, name){
    var greet = name ? ("Hi " + name + ",") : "Hi there,";
    var esc = result.escalate ? " I have escalated this to a senior agent because of the urgency, so you are not waiting in the normal queue." : "";
    var dup = result.duplicate ? " This looks related to ticket " + result.duplicate.id + ", so I have linked them to avoid you repeating anything." : "";
    return greet + "\n\n" + REPLIES[result.category] + esc + dup + "\n\nWe aim to reply within " + result.slaHours + " hour" + (result.slaHours===1?"":"s") + " on tickets at this priority. Anything else you can add in the meantime helps us move faster.\n\nThanks for your patience.";
  }

  function triage(text, opts){
    opts = opts || {};
    if(!norm(text)) throw new Error("Ticket text is empty");
    var c = classify(text), u = urgency(text, c.category), s = sentiment(text);
    var dup = findDuplicate(text, opts.queue || []);
    var escalate = u.level === "P1" || s.angry || (u.level === "P2" && c.category === "billing");
    var result = {
      category: c.category, categoryLabel: c.label, team: c.team, confidence: c.confidence, scores: c.scores,
      urgency: u.level, urgencyLabel: u.label, slaHours: u.slaHours, signals: u.signals,
      angry: s.angry, sentimentScore: s.score, escalate: escalate,
      duplicate: dup,
      slaDue: new Date(Date.now() + u.slaHours*3600*1000).toISOString(),
      // honest estimate: manual triage ~6 min, copilot review ~1.5 min
      timeSavedMinutes: 4.5
    };
    result.reply = draftReply(result, opts.name);
    return result;
  }

  function evaluate(labeled){
    var catOk=0, urgOk=0, confusion={}, perCat={};
    labeled.forEach(function(item){
      var r = triage(item.text);
      if(r.category===item.category) catOk++;
      if(r.urgency===item.urgency) urgOk++;
      var k=item.category+" -> "+r.category; confusion[k]=(confusion[k]||0)+1;
      perCat[item.category]=perCat[item.category]||{total:0,correct:0};
      perCat[item.category].total++; if(r.category===item.category) perCat[item.category].correct++;
    });
    var n=labeled.length||1;
    return { n:labeled.length, categoryAccuracy:Math.round(1000*catOk/n)/10,
             urgencyAccuracy:Math.round(1000*urgOk/n)/10, confusion:confusion, perCategory:perCat };
  }

  var api = { CATEGORIES:CATEGORIES, URGENCY:URGENCY, classify:classify, urgency:urgency,
              sentiment:sentiment, similarity:similarity, findDuplicate:findDuplicate,
              triage:triage, evaluate:evaluate };
  if(typeof module!=="undefined" && module.exports) module.exports=api;
  global.TriageEngine=api;
})(typeof window!=="undefined"?window:globalThis);

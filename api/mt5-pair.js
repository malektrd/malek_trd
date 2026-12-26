const crypto = require("crypto");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow","POST"); return res.status(405).json({error:"Method not allowed"}); }
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key) return res.status(500).json({error:"Server configuration is incomplete"});
  const auth=req.headers.authorization||"";
  if(!auth.startsWith("Bearer ")) return res.status(401).json({error:"Authentication required"});
  try {
    const userRes=await fetch(url+"/auth/v1/user",{headers:{apikey:key,Authorization:auth},signal:AbortSignal.timeout(8000)});
    if(!userRes.ok) return res.status(401).json({error:"Invalid session"});
    const user=await userRes.json(), accountId=req.body?.account_id;
    if(typeof accountId!=="string"||!/^[0-9a-f-]{36}$/i.test(accountId)) return res.status(400).json({error:"Invalid account"});
    const accountRes=await fetch(url+"/rest/v1/trading_accounts?id=eq."+encodeURIComponent(accountId)+"&select=id,user_id,platform",{headers:{apikey:key,Authorization:auth},signal:AbortSignal.timeout(8000)});
    if(!accountRes.ok) return res.status(400).json({error:"Unable to verify account"});
    const rows=await accountRes.json();
    if(!rows[0]||rows[0].user_id!==user.id) return res.status(404).json({error:"Account not found"});
    const platform=String(rows[0].platform||"").trim().toLowerCase().replace(/[._-]/g," ").replace(/\s+/g," ");
    if(!/^(mt5|meta ?trader ?5|metatrader5)$/.test(platform)) return res.status(400).json({error:"This account is not configured for MT5"});
    const token="mtrd_"+crypto.randomBytes(32).toString("base64url"), hash=crypto.createHash("sha256").update(token).digest("hex");
    const save=await fetch(url+"/rest/v1/mt5_device_tokens",{method:"POST",headers:{apikey:key,Authorization:auth,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({user_id:user.id,account_id:accountId,token_hash:hash,token_prefix:token.slice(0,10)}),signal:AbortSignal.timeout(8000)});
    if(!save.ok) return res.status(500).json({error:"Could not create secure pairing token"});
    await fetch(url+"/rest/v1/trading_accounts?id=eq."+encodeURIComponent(accountId),{method:"PATCH",headers:{apikey:key,Authorization:auth,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({mt5_sync_enabled:true}),signal:AbortSignal.timeout(8000)});
    return res.status(200).json({success:true,token,instructions:"Copy this token into the MALEK TRD MT5 Expert Advisor. It is shown only once."});
  } catch(e) { return res.status(500).json({error:"Pairing service unavailable"}); }
};
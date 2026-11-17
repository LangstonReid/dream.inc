export function notificationSender():string {
  const from=process.env.NOTIFICATION_FROM?.trim()||process.env.DREAM_NOTIFICATION_FROM?.trim()||'';
  if(!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@dream\.inc$/i.test(from))throw Error('Configure NOTIFICATION_FROM with the verified dream.inc sender');
  return from;
}
export function notificationSenderConfigured():boolean {
  try{notificationSender();return true;}catch{return false;}
}
export function notificationSettings(){
  const from=notificationSender(),base=process.env.DREAM_APP_URL;
  if(!base)throw Error('Configure DREAM_APP_URL for notification links');
  const url=new URL(base);
  if(url.protocol!=='https:'||url.username||url.password)throw Error('DREAM_APP_URL must be an HTTPS application origin');
  return {from,matchesUrl:new URL('/matches',url.origin).href};
}

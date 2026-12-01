"use strict";
function getIstanbulDayWindow(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const values=Object.fromEntries(parts.filter(part=>part.type!=="literal").map(part=>[part.type,part.value]));
 const date=values.year+"-"+values.month+"-"+values.day;
 const start=Date.parse(date+"T00:00:00+03:00");
 return {date,start,end:start+24*60*60*1000};
}
module.exports={getIstanbulDayWindow};

const seoulMonth = new Intl.DateTimeFormat('en', {timeZone: 'Asia/Seoul', month: 'numeric'});

export function inSeason(now = new Date()) {
  const month = Number(seoulMonth.format(now));
  return month === 12 || month <= 2;
}

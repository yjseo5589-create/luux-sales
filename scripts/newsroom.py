"""Collect Korean-language coverage of outdoor media, advertising research and AI.

Feed and query hits are candidates. Preserve the editor's tags on accepted stories,
prefer original reporting, and publish only public headline metadata.
"""
import argparse
import concurrent.futures
from collections import Counter
from http.client import HTTPException
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit, quote
from urllib.request import Request, urlopen
import json
import re
import xml.etree.ElementTree as ET

KST = timezone(timedelta(hours=9))
OUTPUT = Path(__file__).resolve().parents[1] / 'news/feed.json'
CATEGORIES = ('옥외광고', '광고·마케팅', 'AI')
WIRE_FEEDS = ('112', '600', '614', '619', '101')
DIRECT = {
    'hk_economy': ('한국경제','www.hankyung.com','https://www.hankyung.com/feed/economy'),
    'hk_tech': ('한국경제','www.hankyung.com','https://www.hankyung.com/feed/it'),
    'yon': ('연합뉴스', 'www.yna.co.kr', 'https://www.yna.co.kr/rss/industry.xml'),
    'mk': ('매일경제', 'www.mk.co.kr', 'https://www.mk.co.kr/rss/50200011/'),
    'donga': ('동아일보', 'www.donga.com', 'https://rss.donga.com/economy.xml'),
    'et': ('전자신문', 'www.etnews.com', 'https://rss.etnews.com/Section901.xml'),
    'zd': ('지디넷코리아', 'zdnet.co.kr', 'https://feeds.feedburner.com/zdkorea'),
    'samsung': ('삼성전자 뉴스룸', 'news.samsung.com', 'https://news.samsung.com/kr/feed'),
    'sk': ('SKT 뉴스룸', 'news.sktelecom.com', 'https://news.sktelecom.com/feed'),
    'cj': ('CJ 뉴스룸', 'cjnews.cj.net', 'https://cjnews.cj.net/feed/'),
    'ssg': ('신세계 뉴스룸', 'www.shinsegaegroupnewsroom.com', 'https://www.shinsegaegroupnewsroom.com/feed/'),
    'food': ('식품저널', 'www.foodnews.co.kr', 'https://www.foodnews.co.kr/rss/allArticle.xml'),
    'game': ('게임플', 'www.gameple.co.kr', 'https://www.gameple.co.kr/rss/allArticle.xml'),
    'mad': ('매드타임스', 'www.madtimes.co.kr', 'https://www.madtimes.co.kr/rss/allArticle.xml'),
    'brand': ('브랜드브리프', 'www.brandbrief.co.kr', 'https://www.brandbrief.co.kr/rss/allArticle.xml'),
}
OFFICIAL = {'samsung','sk','cj','ssg'}
# Search terms help discovery. The subject of the article determines its category.
SEARCH = {
    'g_ooh': '"옥외광고" OR "DOOH" OR "미디어파사드" OR "디지털 사이니지"',
    'g_oohcase': '"전광판 광고" OR "미디어보드" OR "옥외광고 캠페인" OR "광고물 자유표시구역"',
    'g_gwang': '광화문 "전광판" OR 광화문 "미디어아트" OR 광화문 "미디어월"',
    'g_transit': '"지하철 광고" OR "버스 광고" OR "택시 광고" OR "옥외매체"',
    'g_market': '"광고비" OR "광고 시장" OR "마케팅 트렌드" OR "미디어 트렌드"',
    'g_effect': '"광고 효과" OR "브랜드 인지도" OR "광고 효율" OR "캠페인 성과" OR "광고 피로도"',
    'g_research': '"소비자 트렌드" OR "소비 트렌드" OR "구매 결정" OR "미디어 이용" OR "소비자 인식 조사"',
    'g_channel': '"디지털 광고" OR "마케팅 인사이트" OR "숏폼" "조사" OR "소비자 행동" OR "마케팅 리포트"',
    'g_analysis': '"브랜드 전략" OR "캠페인 분석" OR "마케팅 전략" OR "브랜딩 전략"',
    'g_ai_models': '"AI 모델" OR "생성형 AI" OR "멀티모달" OR "거대언어모델"',
    'g_ai_tools': '"AI 에이전트" OR "AI 비서" OR "AI 서비스" OR "AI 검색"',
    'g_ai_creative': '"영상 생성 AI" OR "이미지 생성 AI" OR "AI 광고 제작" OR "생성형 AI" "콘텐츠"',
    'g_ai_platforms': '"오픈AI" OR "챗GPT" OR "앤트로픽" OR "앤스로픽" OR "제미나이" OR "클로드"',
    'g_ai_korea': '"네이버" "AI" OR "카카오" "AI" OR "국가대표 AI" OR "독자 AI"',
    'g_ai_policy': '"AI기본법" OR "인공지능 기본법" OR "AI 규제" OR "AI 저작권" OR "AI 안전"',
}
FEEDS = {key: url for key, (_, _, url) in DIRECT.items()}
FEEDS.update({key: 'https://news.google.com/rss/search?hl=ko&gl=KR&ceid=KR:ko&q=' +
              quote('('+query+') when:7d') for key, query in SEARCH.items()})
FEEDS.update({key: 'https://api.newswire.co.kr/rss/' +
              ('theme/' if key=='101' else 'industry/')+key for key in WIRE_FEEDS})

MEDIA = re.compile(r'옥외\s*광고|옥외\s*매체|전광판.{0,12}(?:광고|캠페인|송출|상영|홍보|매체)|(?:광고|초대형|디지털|옥외|대형|타임스퀘어).{0,12}전광판|사이니지|미디어\s*(?:파사드|월)|광화문.{0,16}미디어아트|빌보드\s*광고|(?<![a-z])D?OOH(?![a-z])|(?:버스|지하철|택시)\s*광고|광고물\s*자유표시',re.I)
BLOCK = re.compile(r'\[(인사|부고|포토|동정|알림|기고|칼럼|사설|오늘의|사진|종합포토)|주주총회|채용|사망|기탁|후원금|이웃돕기|봉사활동|성금|기부|나눔|수여식|정기\s*총회|불법\s*(광고물|현수막)|피해|사고 발생|추락|화재 발생|단속|위반|철거')
LOCAL = re.compile(
    r'삼성|현대|제네시스|기아|KGM|쌍용|엘지|LG|네이버|카카오|SK|KT|한화|두산|포스코|롯데|한진|대한항공|아시아나|제주항공|신세계|이마트|SSG|'
    r'CJ|농심|농협|풀무원|하림|삼양|오뚜기|빙그레|정관장|아모레|일리윤|올리브영|무신사|한섬|에이피알|쿠팡|배민|배달의민족|컬리|신한|하나은행|우리은행|'
    r'국민은행|기업은행|전북은행|대구은행|KB|iM뱅크|토스|미래에셋|교보|메리츠|넥슨|넷마블|크래프톤|펄어비스|컴투스|엔씨소프트|스마일게이트|티빙|야놀자|'
    r'하나투어|모두투어|노랑풍선|야나두|교원|웅진|대교|일룸|한샘|한국전력|한국투자|국내 (?:기업|브랜드|스타트업|최초)|국산|주식회사|㈜|제약|건설|중공업|'
    r'주택|아파트|푸르지오|자이,|힐스테이트|대우|광동|동아오츠카|동원|매일유업|한국콜마|휴온스|동국|코웨이|오리온|한미약품|대웅|유한양행|보령|종근당|'
    r'유한킴벌리|이디야|파리바게뜨|컴포즈|메가커피|커피빈코리아|교촌|맘스터치|한솥|bhc|BBQ|굽네|뚜레쥬르|투썸|애경|다이소|GS25|세븐일레븐|CU[, ]|'
    r'오비맥주|하이트진로|부산은행|광주은행|전주은행|새마을금고|아이소이|삼성물산|동서식품|해태제과|메가MGC커피|슈퍼주니어|NE능률|비상교육|메가스터디|코오롱|테솔로|하프클럽|대원씨아이')
AI_SUBJECT = re.compile(
    r'(?<![a-z])(?:AI|GenAI|AGI|LLMs?|sLLM|GPT|ChatGPT|Gemini|Claude|Copilot|Grok|DeepSeek)(?![a-z])|'
    r'인공\s*지능|(?:거대|대규모)\s*언어\s*모델|멀티모달|에이전틱|오픈AI|OpenAI|앤[트스]로픽|'
    r'제미나이|챗지피티|챗GPT|코파일럿|하이퍼클로바|딥시크|클로드(?!\s*(?:모네|드뷔시))', re.I)
AI_NOISE = re.compile(
    r'조류\s*(?:인플루엔자|독감)|고병원성|방역|코스닥|나스닥|ETF|가상자산|상장 첫날|'
    r'목표가|종목|증시|주가|특징주|시황|테마주|관련주|영업익|영업이익|실적|배당|주식|증권가|'
    r'주가전망|채용|임명|위촉|인사발령|기념식|수상|표창|공로상|시상식|취임|참가자|모집|수료|'
    r'성료|협약|MOU|교육생|교육과정|세미나|포럼 개최|아카데미|강좌|설명회|할인|기획전|사은품', re.I)
AI_TOPICS = [
    ('정책·규제', r'기본법|규제|가이드라인|저작권|법안|정책|의무화|안전기준|표시 의무'),
    ('콘텐츠 제작', r'영상|이미지|동영상|광고 제작|크리에이티브|콘텐츠 제작|디자인 도구|음성 합성'),
    ('모델·연구', r'모델|언어모델|LLM|멀티모달|추론|학습 성능|벤치마크|오픈소스|연구진|GPT[- ]?\d'),
    ('에이전트', r'에이전트|에이전틱|비서|코파일럿|업무 자동화'),
    ('도구·서비스', r'출시|첫선|공개|선보|서비스|업데이트|기능|검색|플랫폼|솔루션|시범 운영|정식 지원'),
    ('도입·활용', r'적용|도입|활용|전환|사용자|이용자|생산성|자동화|이용률|상용화|실증'),
]


def clean(value):
    # Remove actual markup before unescaping a movie or product name in angle brackets.
    return ' '.join(unescape(re.sub(r'<(?:/?(?:img|a|br|p|span|div|strong|b|li|ul|ol|font|em)\b)[^>]*>', ' ', value, flags=re.I)).split())


def parse(key, data):
    if len(data) > 2500000 or b'<!DOCTYPE' in data.upper():
        raise ValueError('unexpected XML')
    stories = []
    for item in ET.fromstring(data).findall('./channel/item'):
        title = clean(item.findtext('title') or '')
        url = (item.findtext('link') or '').strip()
        if key in SEARCH:
            source = clean(item.findtext('source') or '')
            if not source or len(source)>55 or not re.fullmatch(
                    r'https://news\.google\.com/rss/articles/[a-zA-Z0-9_-]+(?:\?[^\s]*)?',url):
                continue
            if title.endswith(' - '+source):
                title = title[:-len(source)-3].rstrip()
        else:
            source, host, _ = DIRECT.get(key, ('뉴스와이어','www.newswire.co.kr',''))
            if key == 'food' and url.startswith('http://www.foodnews.co.kr/'):
                url = 'https:'+url[5:]
            if not url.startswith('https://'+host+'/'):
                continue
        if not re.search('[가-힣]',title) or len(title)>210 or len(url)>2000:
            continue
        raw = (item.findtext('pubDate') or '').strip()
        try:
            stamp = (datetime.fromisoformat(raw) if re.match('^20[0-9]{2}-',raw)
                     else parsedate_to_datetime(raw))
            stamp = (stamp if stamp.tzinfo else stamp.replace(tzinfo=KST)).astimezone(KST)
        except (ValueError, TypeError, OverflowError):
            continue
        # Search descriptions contain related headlines from other publishers.
        intro = '' if key in SEARCH else clean(item.findtext('description') or '')[:180]
        stories.append(dict(title=title,url=url,date=stamp.isoformat(timespec='seconds'),
                            source=source,sector='',
                            topic='',_key=key,_intro=intro))
    return stories


# An insight must identify a marketing question AND a finding, comparison or analysis.
INSIGHT_BEATS = [
    ('광고 시장',r'광고\s*(?:비|시장|예산|지출)|경쟁\s*PT\s*시장|미디어\s*믹스'),
    ('효과·측정',r'ROAS|광고\s*(?:효과|효율|피로도|성과|측정|전환)|캠페인\s*성과|브랜드\s*인지도|전환율|고객\s*행동'),
    ('미디어 이용',r'(?:OTT|숏폼|유튜브|넷플릭스|SNS|소셜미디어|미디어|동영상).{0,14}(?:이용|시청|사용률|점유율|이탈률)'),
    ('전략 분석',r'(?:브랜드|브랜딩|광고|마케팅|캠페인)\s*(?:전략|사례|분석|트렌드|인사이트|리포트)|트렌드 분석부터 광고|디지털\s*PR'),
    ('소비자 행동',r'소비자?\s*(?:트렌드|행동|인식|조사|심리|선호)|구매\s*(?:결정|경로|행태|요인|전환)|고객 후기|팝업스토어\s*트렌드'),
]
INSIGHT_NOISE = re.compile(
    r'수상|대상 수|어워드|시상|선정|후원|성과 인정|광고대상|광고 대상|공모전|수료|행사 개최|포럼|논란|해명|의혹|'
    r'강연|특강|세미나|협약|교육|채용|행사 성료|목표가|주가|실적|기탁|정당|의회|국감|정치|선거|장관상|사회공헌|'
    r'페이백|리베이트|모닝 인사이트|영업익|유튜버|무료 체험|수확|겨냥한|아카데미|산학|참가자|발탁|모집|혜택|매출|설명회|신제품|출시|론칭|오픈 행사|신상품')
EVIDENCE = re.compile(
    r'분석|조사|전망|리포트|보고서|연구|트렌드\s*(?:전략|키워드|변화)|마케팅 트렌드|인사이트|데이터|'
    r'비교|차이|어떻게|왜 |이유|비결|악순환|[0-9]+가지|통했다|변화|바뀐다|줄고|증가|감소|차지|점유율|'
    r'비중|급증|성장|이탈|최적화|수준|달라진|[0-9]+(?:[.][0-9]+)?\s*(?:%|배|조\s*원|억\s*달러)|명 중')


def marketing_insight(title):
    if INSIGHT_NOISE.search(re.sub(r'광고\s*전환\s*매출', '', title)) or not EVIDENCE.search(title):
        return
    for topic,pattern in INSIGHT_BEATS:
        if re.search(pattern,title,re.I):
            return topic


def classify(item):
    title = item['title']
    # Published articles can have editorial context absent from the RSS headline.
    if item.get('curated') and item.get('sector') in CATEGORIES and item.get('topic'):
        return item['sector'], item['topic']
    if BLOCK.search(title.removeprefix('[기고]')) or re.search('표창|시상식|수상|성료|영예', title):
        return
    if MEDIA.search(title) or (item.get('_key') in ('mad','brand','112') and MEDIA.search(item.get('_intro',''))):
        if re.search('온정|지부,|옥외광고대상전 전국|저소득|김장|전달식|불우|장학생|장학금|자원봉사|복지|취약계층|사랑의|정비|대청소|송년회|지부장|모금|재능기부',title):
            return
        topic = '매체 동향'
        if re.search('가이드|조례|규제|법안|법률|설치 기준|허용|제도',title):
            topic = '정책·규제'
        elif re.search('캠페인|광고대상|수상|파사드|전시|상영|집행',title):
            topic = '집행 사례'
        elif re.search('데이터|기술|솔루션|측정|AI|프로그램매틱',title):
            topic = '기술·측정'
        return '옥외광고',topic
    insight = marketing_insight(title)
    if insight:
        return '광고·마케팅',insight
    if AI_SUBJECT.search(title) and not AI_NOISE.search(title):
        for topic, pattern in AI_TOPICS:
            if re.search(pattern, title, re.I):
                return 'AI', topic


def signature(s):
    title = re.sub(r'^\[[^]]+\]', '', s['title']).lower()
    title = title.replace(chr(96),"'").replace("패스 오브 엑자일","poe ").replace("아성다이소","다이소")
    words = set(re.findall('[가-힣a-z0-9]{2,}',title))
    generic = set('캠페인 광고 모델 옥외광고 디지털 광고비 ai 생성형 인공지능 에이전트 서비스 신규 새로운 신제품 최초 공개 출시 국내 시작 정식 내년 글로벌 진행 확대 강화 기념 선보여 고객 브랜드 2026 2027'.split())
    words -= generic
    compact = re.sub('[^가-힣a-z0-9]', '',title)
    # Repeated phrases such as "AI 에이전트 공개" are not identifying details.
    distinct = ''.join(word for word in re.findall('[가-힣a-z0-9]+',title) if word not in generic)
    trigrams = {distinct[i:i+3] for i in range(len(distinct)-2)}
    products = set(re.findall(r'''[‘“"']([^’”"']{2,32})[’”"']''',title))
    products -= generic
    brands = {m.group().lower() for m in LOCAL.finditer(s['title'])}
    return compact,words,trigrams,products,brands


def duplicate(a,b,same_topic):
    title,words,grams,products,brands = a
    old,terms,other,old_products,old_brands = b
    if title==old or (min(len(title),len(old))>=12 and (title in old or old in title)):
        return True
    common = words & terms
    specific = sum(len(w) for w in common)
    if products & old_products and (brands & old_brands or any(len(p)>=5 for p in products & old_products)):
        return True
    if brands & old_brands:
        if products & terms or old_products & words:
            return True
        if len(common)>=3 and specific>=10:
            return True
    if same_topic and len(common)>=2 and specific>=6:
        return True
    overlap = len(grams & other)
    return overlap>=6 and overlap >= (.46 if same_topic else .68)*min(len(grams),len(other))


def importance(item, now, publishers):
    """Editorial priority within one desk. No amount of coverage keeps a stale story on top."""
    title, topic, desk = item['title'], item['topic'], item['sector']
    published = datetime.fromisoformat(item['date'])
    age = (now-published).total_seconds()/3600
    # Reprints add limited evidence of reach. Count publishers, never repeated feeds.
    score = 4 * min(3, max(0, len(publishers)-1))
    if desk == '옥외광고':
        if re.search(r'광화문|룩스|서울역|강남역|명동|코엑스|잠실|성수동|여의도', title):
            score += 18
        if re.search(r'자유표시|규제|허용|개정|완화|시행|매체.{0,15}(?:추가|확대|신설)|신규.{0,12}매체|수주|도입|운영권',title):
            score += 24
        if re.search(r'DOOH|사이니지|프로그램매틱|측정|데이터|효과|시장|광고대상|최초',title,re.I):
            score += 14
        if re.search(r'개막|신설|첫선|공개|도입|확대|경쟁|효과|\d+%',title):
            score += 8
        if re.search(r'가이드북|가이드라인|간판|현수막',title):
            score -= 20
    elif desk == '광고·마케팅':
        if re.search(r'한국|국내|한국인|세대|[0-9]대|[0-9]세', title) or LOCAL.search(title):
            score += 13
        if re.search(r'광고비|예산|구매|전환율|효과|효율|도달률|시청률|매체별|인지도|이용률|ROAS',title,re.I):
            score += 16
        if re.search(r'\d+(?:\.\d+)?\s*(?:%|배|조 원|억원|억달러|명 중)|비교|증가율|점유율',title):
            score += 14
        if re.search(r'보고서|분석|설문|리포트|연구|조사',title):
            score += 6
    else:
        if re.search(r'국내|한국|네이버|카카오|오픈AI|OpenAI|앤[트스]로픽|구글|챗GPT|클로드|제미나이', title, re.I):
            score += 14
        if re.search(r'출시|공개|도입|개방|업데이트|상용화|시행|발표|시범 서비스', title):
            score += 14
        if re.search(r'광고|영상|이미지|생성형|에이전트|모델|멀티모달|저작권|기본법|규제', title):
            score += 12
    horizon,decay = {'옥외광고':(168,.26),'광고·마케팅':(96,.36),'AI':(72,.48)}[desk]
    return min(60,score) - age*decay - max(0,age-horizon)*.75, published


def select(incoming, previous, now):
    candidates = []
    reviewed = {s['url']:s for s in previous if s.get('curated') and s.get('sector') in CATEGORIES}
    for story in incoming + previous:
        story = reviewed.get(story['url'], story)
        date = datetime.fromisoformat(story['date'])
        if date > now or date < now-timedelta(days=21):
            continue
        result = classify(story)
        if not result:
            continue
        sector,topic = result
        if sector == 'AI' and date < now-timedelta(days=10):
            continue
        item = {k:story[k] for k in ('title','url','date','source')}
        item.update(sector=sector,topic=topic,curated=True)
        host = urlsplit(item['url']).hostname
        priority = (3 if host in {DIRECT[k][1] for k in OFFICIAL} else
                    0 if host=='news.google.com' else 1 if host=='www.newswire.co.kr' else 2)
        candidates.append((priority,date,item))
    # Pick one link per announcement first, then sort the desks by opportunity and time.
    seen, clusters = set(), []
    for _, _, item in sorted(candidates,key=lambda row:row[:2],reverse=True):
        if item['url'] in seen:
            continue
        seen.add(item['url'])
        sig = signature(item)
        for old,lead,publishers in clusters:
            if item['title']==lead['title']:
                publishers.add(item['source'])
                break
            # Distinct articles already reviewed together should not collapse on later runs.
            if item['url'] in reviewed and lead['url'] in reviewed:
                continue
            if item['sector']==lead['sector'] and duplicate(sig,old,lead['topic']==item['topic']):
                publishers.add(item['source'])
                break
        else:
            clusters.append((sig,item,{item['source']}))
    unique = [(importance(item,now,publishers),item) for _,item,publishers in clusters]
    unique.sort(key=lambda pair: pair[0],reverse=True)
    # Reserve the first five slots of each desk before filling the rest of the bounded index.
    counts = Counter()
    front,rest = [],[]
    for _,item in unique:
        counts[item['sector']] += 1
        (front if counts[item['sector']]<=5 else rest).append(item)
    return (front+rest)[:480]


def main():
    args = argparse.ArgumentParser()
    args.add_argument('--fixtures', type=Path)
    opts = args.parse_args()
    def fetch(pair):
        key,url = pair
        try:
            if opts.fixtures:
                data = (opts.fixtures/(key+'.xml')).read_bytes()
            else:
                request = Request(url,headers={'User-Agent':'LUUX-Newsroom/1.0 (RSS reader)'})
                with urlopen(request,timeout=15) as response:
                    data = response.read(2500001)
            return parse(key,data)
        except (OSError,HTTPException,ET.ParseError,ValueError,LookupError) as error:
            print(key, type(error).__name__)
            return []
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
        feeds = list(executor.map(fetch,FEEDS.items()))
    now = datetime.now(KST)
    incoming = [s for feed in feeds for s in feed if now-timedelta(days=21)<=datetime.fromisoformat(s['date'])<=now]
    healthy = {k for k,feed in zip(FEEDS,feeds) if feed and any(
        now-timedelta(days=7)<=datetime.fromisoformat(s['date'])<=now for s in feed)}
    print('No recent items:',sorted(FEEDS.keys()-healthy))
    print('Fresh candidates:',len(incoming),'from',len(healthy),'feeds')
    # Do not let a failed search service silently turn the desk into a press-release feed.
    for label,keys in [('search',SEARCH),('media',DIRECT),('wire',WIRE_FEEDS)]:
        if not healthy.intersection(keys):
            print('::warning::No fresh headlines from '+label)
    if len(incoming)<6 or len(healthy)<3:
        raise SystemExit('Too few fresh items. Retaining the previous edition.')
    previous = json.loads(OUTPUT.read_text(encoding='utf8'))['stories'] if OUTPUT.exists() else []
    selected = select(incoming,previous,now)
    if {item['sector'] for item in selected} != set(CATEGORIES):
        raise SystemExit('Incomplete newsroom. Retaining the previous edition.')
    print('Publishers:',len({s['source'] for s in selected}),Counter(s['sector'] for s in selected))
    edition = dict(updated=now.isoformat(timespec='seconds'),stories=selected)
    OUTPUT.write_text(json.dumps(edition,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(len(selected),'stories from',sum(bool(f) for f in feeds),'feeds')


if __name__ == '__main__':
    main()

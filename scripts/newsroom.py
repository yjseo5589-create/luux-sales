"""LUUX newsroom editorial policy.

Scan official newsrooms, national/industry RSS, seven-day Korean news searches
(by industry and by event), and release feeds. Query matches are candidates only.
Require a named launch, anniversary, experience, promotion or campaign. Prioritize
local issuers and Gwanghwamun. Keep market research and OOH industry coverage separate from leads.
Group coverage of the same announcement and prefer first-party links. Preserve
up to 10 days of leads and 21 days of OOH reporting through partial feed failures.
Emit public headline metadata only. Never send CRM data to a search provider.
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
# Prefer dedicated desks when a release is syndicated in several categories.
CATEGORIES = {
    '식음료': '916 912 911', '뷰티·패션': '904 901 903', '자동차·모빌리티': '1806 1800',
    '금융': '201 202 204 207 200', '여행·레저': '1301 1305 1804 1306 1307 1300',
    '문화·엔터': '1201 1205 1206 1207 1212 621 1302 1200',
    '제약·헬스케어': '1004 1006 1001 1000', '유통·이커머스': '915 914 905 902 907 908 900',
    'IT·플랫폼': '608 602 612 614 600', '건설·부동산': '417', '교육': '1106 1100',
    '광고·마케팅': '112', '': '619 1501 400 113 102 101 103 120 122',
}
DESKS = {key: sector for sector, keys in CATEGORIES.items() for key in keys.split()}
DIRECT = {
    'hk_economy': ('한국경제','www.hankyung.com','https://www.hankyung.com/feed/economy'),
    'hk_tech': ('한국경제','www.hankyung.com','https://www.hankyung.com/feed/it'),
    'hk_property': ('한국경제','www.hankyung.com','https://www.hankyung.com/feed/realestate'),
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
# One search per beat, plus cross-industry signals. Do not restrict discovery to a publisher list.
SEARCH = {
    'g_market': ('광고·마케팅', '"광고비" OR "광고 시장" OR "마케팅 트렌드" OR "미디어 트렌드"'),
    'g_effect': ('광고·마케팅', '"광고 효과" OR "브랜드 인지도" OR "광고 효율" OR "캠페인 성과" OR "광고 피로도"'),
    'g_research': ('광고·마케팅', '"소비자 트렌드" OR "소비 트렌드" OR "구매 결정" OR "미디어 이용" OR "소비자 인식 조사"'),
    'g_channel': ('광고·마케팅', '"디지털 광고" OR "마케팅 인사이트" OR "숏폼" "조사" OR "소비자 행동" OR "마케팅 리포트"'),
    'g_analysis': ('광고·마케팅', '"브랜드 전략" OR "캠페인 분석" OR "마케팅 전략" OR "브랜딩 전략"'),
    'g_education': ('교육', '"교육" "출시" OR "교육" "오픈" OR "학습" "출시" OR "교육" "론칭"'),
    'g_manufacturing': ('', '"로봇" "공개" OR "로봇" "출시" OR "신제품" "산업용" OR "에너지" "신제품"'),
    'g_retail': ('유통·이커머스', '"기획전" OR "신규 매장" OR "플래그십 스토어"'),
    'g_ent': ('문화·엔터', '"개봉 확정" OR "컴백 확정" OR "티켓 오픈"'),
    'g_season': ('', '"한정판" OR "시즌 한정" OR "콜라보 출시"'),
    'g_mobile': ('', '"정식 출시" OR "서비스 오픈" OR "사전 예약"'),
    'g_brandday': ('', '"주년 기념" "이벤트" OR "주년 기념" "한정판" OR "주년 기념" "프로모션"'),
    'g_oohcase': ('옥외광고', '"전광판 광고" OR "미디어보드" OR "옥외광고 캠페인" OR "광고물 자유표시구역"'),
    'g_ooh': ('옥외광고', '"옥외광고" OR "DOOH" OR "미디어파사드" OR "디지털 사이니지"'),
    'g_gwang': ('', '광화문 팝업 OR 광화문 캠페인 OR 광화문 체험존 OR 광화문 페스티벌'),
    'g_anniv': ('', '"창립" "주년" OR "출시" "주년" OR "주년 기념"'),
    'g_event': ('', '"팝업스토어" OR "플래그십 스토어" OR "브랜드 팝업"'),
    'g_adcampaign': ('', '"신규 캠페인" OR "브랜드 캠페인" OR "광고 모델" OR "리브랜딩"'),
    'g_foodbiz': ('식음료', '"신메뉴" OR "신제품" 식품 OR "시즌 한정" 음료'),
    'g_beauty': ('뷰티·패션', '"뷰티" 출시 OR "화장품" 신제품 OR "패션" 론칭'),
    'g_auto': ('자동차·모빌리티', '"사전계약" OR "신차" 출시 OR "전기차" 출시'),
    'g_fin': ('금융', '"은행" 출시 OR "카드" 출시 OR "보험" 신상품 OR "증권" 신규 서비스'),
    'g_tour': ('여행·레저', '"여행" 기획전 OR "호텔" 패키지 OR "신규 취항" OR "리조트" 오픈'),
    'g_culture': ('문화·엔터', '"개봉 확정" OR "게임" 사전예약 OR "콘서트" 개최 OR "신작" 출시'),
    'g_health': ('헬스케어', '"건강기능식품" 출시 OR "제약" 신제품 OR "헬스케어" 출시'),
    'g_living': ('유통·이커머스', '"백화점" 오픈 OR "유통" 기획전 OR "가구" 신제품 OR "이마트" 행사'),
    'g_ict': ('IT·플랫폼', '"서비스 출시" OR "신규 서비스" OR "가전" 신제품 OR "통신" 사전예약'),
    'g_property': ('부동산', '"견본주택" 개관 OR "분양 돌입" OR "분양 시작"'),
    'g_edu': ('교육', '"교육" 출시 OR "학습" 출시 OR "신규 강좌" OR "에듀테크" 론칭'),
    'g_electronics': ('', '"신제품" "가전" OR "첫 공개" "디스플레이" OR "반도체" "신제품" OR "출시" "노트북"'),
    'g_energy': ('', '"신제품" "배터리" OR "신제품" "화학" OR "신제품" "태양광" OR "공개" "수소"'),
    'g_telecom': ('', '"통신" "요금제" "출시" OR "로밍" "이벤트" OR "통신사" "프로모션"'),
    'g_apps': ('', '"네이버" "신규 서비스" OR "카카오" "신규 기능" OR "AI 서비스" "정식 출시"'),
    'g_industry': ('', '"로봇" 신제품 OR "건설" 신규 브랜드 OR "에너지" 첫 공개 OR "산업" 신제품'),
}
FEEDS = {key: url for key, (_, _, url) in DIRECT.items()}
FEEDS.update({key: 'https://news.google.com/rss/search?hl=ko&gl=KR&ceid=KR:ko&q=' +
              quote('('+query+') when:7d') for key, (_, query) in SEARCH.items()})
FEEDS.update({key: 'https://api.newswire.co.kr/rss/' +
              ('theme/' if key in ('101','103','120','122') else 'industry/')+key for key in DESKS})

MEDIA = re.compile(r'옥외\s*광고|옥외\s*매체|전광판.{0,12}(?:광고|캠페인|송출|상영|홍보|매체)|(?:광고|초대형|디지털|옥외|대형|타임스퀘어).{0,12}전광판|사이니지|미디어\s*(?:파사드|월)|광화문.{0,16}미디어아트|빌보드\s*광고|(?<![a-z])D?OOH(?![a-z])|(?:버스|지하철|택시)\s*광고|광고물\s*자유표시',re.I)
BLOCK = re.compile(r'\[(인사|부고|포토|동정|알림|기고|칼럼|사설|오늘의|사진|종합포토)|주주총회|채용|사망|기탁|후원금|이웃돕기|봉사활동|성금|기부|나눔|수여식|정기\s*총회|불법\s*(광고물|현수막)|피해|사고 발생|추락|화재 발생|단속|위반|철거')
NO_LEAD = re.compile(
    r'전석 매진|방한용품 지원|전·현직 임직원|선후배.{0,8}집결|퇴직사우|기부금|지원센터,|학습관,|성과 인정|성료|성황리|마무리|종료|결산|판매량|사상 최대|매출|영업익|영업이익|실적|인수|상장|유상증자|주가|목표가|돌파|완판|수상|수상작|대상.{0,5}수상|'
    r'광고대상|어워[드즈]|수상자|우수상|금상|선정|표창|공로|전망|설문|협약|MOU|포럼|세미나|예배|기념식|워크숍|논란|취소|연기|리콜|부작용|임상|'
    r'특허|인증 획득|기자간담회|일정 변경|루머|출시설|출시 후|출시 이후|출시 한 달|프로젝트 수주|분석|투자 유치|축하|위촉|한눈에|잇따라|줄줄이|'
    r'업계,|모음|브리핑|동향|트렌드|전략 통|반응 뜨|정치|대통령|선거|정당|집회|노조|장학|동문회|교회|복지관|복지센터|위원회|협회|연합회|로타리|'
    r'유니세프|진흥원|학회|관리원|혁신센터|출판기념|포상|지원사업|흥행|돌풍|테스트 중단|누적|만에|명 방문|방문객|온정|재출시 요청|개최 결과|건립|기자회견|무료배식|'
    r'^[가-힣]{2,4}(?:시|군|구),|상공회의소|동호회|공단|가짜|가이드북|제휴 체결|인력 양성|급증|재조명|불매|전년 대비|신기술 지정|총동문|'
    r'교육문화원|교육원|교육과,|국토안전원|학교|경기도주식회사|동서대|공항공사|유통 PICK|지상갤러리|미술관|갤러리|기획전시|'
    r'농식품부|교육부,|정부,|지자체|시청,|군청|교육청|대학교|재단|박물관|기념관',re.I)
FOREIGN = re.compile(
    r'컬러풀,|TCL(?:[, ]|$)|소니,|에픽게임즈|오하요유업|렉서스|클로드 듀엣|에이온,|\[해외|비즈니스와이어|PRNewswire|Business Wire|GlobeNewswire|글로브뉴스와이어|외국계|해외 브랜드|일본 기업|중국 기업|'
    r'미국 기업|중국차|수입차|(?:글로벌|국내) 총판|한국법인|[가-힣A-Za-z]코리아(?:\s|,)|지커|비야디|BYD|테슬라|벤츠|아우디|도요타|'
    r'토요타|BMW|볼보|폭스바겐|혼다|화웨이|샤오미|틱톡|구글|애플|엔비디아|메타,|마이크로소프트|아디다스|나이키|포트넘|펩시|코카콜라|에이수스|레이저,|'
    r'호찌민|필리핀항공|로블록스|비트고|필드가이드|포타닉스|디지털 익스트림즈|넷이즈|4Divinity|인비보스크라이브|다우존스|호시노|에미레이트|히트포|'
    r'HitPaw|쇼피,|나스닥|DBS,|VSIP|레노버|룰루레몬|쌤소나이트|덴마크.{0,8}브랜드|스위스 명품|중국산|엔야뮤직|중국 기업|中지커|中 갤봇|캐논코리아|OpenAI|DomoAI|사이게임스|챗GPT|오픈AI|앤트로픽|메타 AI|써모스|넷플릭스,',re.I)
LOCAL = re.compile(
    r'삼성|현대|제네시스|기아|KGM|쌍용|엘지|LG|네이버|카카오|SK|KT|한화|두산|포스코|롯데|한진|대한항공|아시아나|제주항공|신세계|이마트|SSG|'
    r'CJ|농심|농협|풀무원|하림|삼양|오뚜기|빙그레|정관장|아모레|일리윤|올리브영|무신사|한섬|에이피알|쿠팡|배민|배달의민족|컬리|신한|하나은행|우리은행|'
    r'국민은행|기업은행|전북은행|대구은행|KB|iM뱅크|토스|미래에셋|교보|메리츠|넥슨|넷마블|크래프톤|펄어비스|컴투스|엔씨소프트|스마일게이트|티빙|야놀자|'
    r'하나투어|모두투어|노랑풍선|야나두|교원|웅진|대교|일룸|한샘|한국전력|한국투자|국내 (?:기업|브랜드|스타트업|최초)|국산|주식회사|㈜|제약|건설|중공업|'
    r'주택|아파트|푸르지오|자이,|힐스테이트|대우|광동|동아오츠카|동원|매일유업|한국콜마|휴온스|동국|코웨이|오리온|한미약품|대웅|유한양행|보령|종근당|'
    r'유한킴벌리|이디야|파리바게뜨|컴포즈|메가커피|커피빈코리아|교촌|맘스터치|한솥|bhc|BBQ|굽네|뚜레쥬르|투썸|애경|다이소|GS25|세븐일레븐|CU[, ]|'
    r'오비맥주|하이트진로|부산은행|광주은행|전주은행|새마을금고|아이소이|삼성물산|동서식품|해태제과|메가MGC커피|슈퍼주니어|NE능률|비상교육|메가스터디|코오롱|테솔로|하프클럽|대원씨아이')
EVENTS = [
    ('기념일',r'(?:창립|브랜드|출시|설립|창사|오픈|론칭|데뷔|기념|맞[아이]).{0,26}\d+\s*주년|\d+\s*주년'),
    ('팝업·체험',r'팝업|체험존|체험관|론칭쇼|쇼케이스|플래그십\s*(스토어|매장)'),
    ('사전예약',r'사전\s*(?:예약|등록|계약|판매|예매)|예약\s*판매|티켓\s*오픈'),
    ('신규 오픈',r'(?:매장|지점|호점|센터|호텔|스토어|매점|점|리조트).{0,15}(?:오픈|개관|개장|새 단장|리뉴얼)|개점|신규\s*취항|분양\s*(?:시작|돌입|개시)|견본주택.{0,16}(?:개관|오픈)'),
    ('브랜드·캠페인',r'리브랜딩|신규 브랜드|(?:브랜드|광고|전속)\s*모델.{0,18}(?:발탁|선정|기용|변신|공개)|앰버서더.{0,10}발탁|(?:브랜드|광고|신규)\s*캠페인|캠페인.{0,14}(?:전개|시작|개시|론칭|진행)|신규 광고|방학.{0,18}캠페인'),
    ('신제품·서비스',r'출시|론칭|런칭|첫선|첫 선|선보|(?:신제품|신작|신차|디자인|신모델|라인업|신메뉴|CES|신상품).{0,50}공개|최초 공개|첫 공개|정식 오픈|강좌 개설|신규 강좌|(?:앱|서비스).{0,15}(?:오픈|시작|개시)|개봉 확정|컴백 확정|신메뉴|신제품.{0,16}(?:종|한정)'),
    ('시즌·프로모션',r'기획전(?!시)|프로모션|한정판|시즌 한정|(?:겨울|연말|여름|봄|가을|크리스마스).{0,22}(?:패키지|이벤트|특가)|(?:콘서트|페스티벌|전시회).{0,12}개최'),
]
# Assign by the advertised business, not the distribution channel, query or venue.
# Desks adapted from hankyung.com/industry, /tech and mk.co.kr/news/business.
SECTORS = [
    ('건설·부동산',r'건축자재|단열재|분양|견본주택|모델하우스|아파트|오피스텔|재건축|재개발|건설사|공동중개|공인중개사'),
    ('금융',r'네이버페이|카카오페이|머니카드|간편결제|한패스|대출|투자그룹|은행|증권|체크카드|신용카드|(?:현대|하나|삼성|신한|우리|롯데|국민|BC)카드|보험|금융|적금|예금|핀테크|뱅크|토스,|주주우대'),
    ('자동차·모빌리티',r'자동차|현대차|현대위아|기아[, ]|전기차|신차|SUV|제네시스|모빌리티|KGM|쏘카|카셰어링|택시|카카오모빌리티'),
    ('통신·네트워크',r'SK텔레콤|SKT|(?<![a-zA-Z])KT(?:[,· ]|$)|LG유플러스|LGU[+]|로밍|알뜰폰|요금제|통신사|데이터센터'),
    ('반도체·전자',r'메인보드|디스플레이|LGD[, ]|반도체(?!클러스터)|CPU|GPU|SSD|스마트홈|로봇청소기|스마트폰|냉장고|가전|노트북|전자기기|오디오|갤럭시|몬스타기어|씨넥스존|D램|에어컨|태블릿'),
    ('IT·플랫폼',r'제조AX|콜트래킹|소프트웨어|클라우드|보안 플랫폼|시큐리티|AI 비서|AI 서비스|신년운세|연락처|카카오맵|카카오톡,|네이버지도|[앱어]플리케이션'),
    ('로봇·기계장비',r'휴머노이드|로봇|중공업|건설기계|지게차|조선소|조선해양|공작기계|공장자동화|드론|3D 프린터|현대건설기계'),
    ('에너지·화학',r'배터리|태양광|에너지|수소연료|화학|이차전지|정유사|정유업|석유'),
    ('제약·헬스케어',r'이너뷰티|유한양행|종근당|제약|건강기능|의료|헬스케어|비타민|정관장|휴온스|바이오|의약품|유산균|콜라겐|건기식'),
    ('여행·레저',r'노랑풍선|관광|항공|호텔|리조트|여행|투어|레저|골프|항공편|놀이공원|테마파크|롯데월드|에버랜드|스키장'),
    ('교육',r'NE능률|교과서|강의|에듀|학습|교육|강좌|유아동 전집|수능|겨울방학 공부'),
    ('뷰티·패션',r'아이소이|더마|스킨1004|에이피알|포맨트|신발|르무통|센텔리안|헤어케어|패션|스킨케어|화장품|뷰티|향수|클렌저|일리윤|아모레|메이크업|의류|무신사|올리브영|주얼리|젠틀몬스터|루이까또즈|어노브|스니커즈|하프클럽|캐시미어|몽클로스'),
    ('식음료',r'오하요유업|샹츠마라|요아정|동원F&B|삼진어묵|BHC|파리바게뜨|빙그레|롯데리아|BBQ|푸드빌|사조대림|제과|수산물|과일|어묵|홍삼차|돼지|한우|음식|식음료|카페|식품|베이커리|커피|치킨|음료|맥주|신메뉴|소주|피자|버거|식당|케이크|디저트|라면|과자|외식|농심|하림|하이트진로|풀무원|오뚜기|투썸|스타벅스|머랭롤|달걀|유정란|이유식|삼립|스키틀즈|카누|뚜레쥬르'),
    ('게임·콘텐츠',r'스마일게이트|크래프톤|도깨비의세계|펄어비스|닌텐도|게임|웹툰|컴투스|넥슨|넷마블|엔씨소프트|대원씨아이|슬램덩크|메탈카드봇|애니메이션'),
    ('문화·엔터',r'CGV|컴백 확정|티켓 오픈|공연|콘서트|팬미팅|뮤지컬|전시회|개봉|페스티벌|불꽃쇼|엔터테인먼트|티빙|극장|드라마|엔터,'),
    ('가구·생활용품',r'쓰레기통|매트리스|침대|가구|일룸|한샘|신세계까사|주방용품|생활용품|침구|세제|밀폐용기'),
    ('유통·이커머스',r'GS25|다이소|세븐일레븐|트레이더스|백화점|마트|편의점|패키지몰|SSG|신세계|오픈마켓|유통|쿠팡|쇼핑|플래그십스토어|신규 매장|아울렛|홈쇼핑|롯데.{0,15}개점|CU[, ]'),
    ('철강·소재',r'제철|철강|포스코|금속소재'),
    ('반도체·전자',r'삼성전자|LG전자|SK하이닉스|에브리봇'),
    ('IT·플랫폼',r'플랫폼|네이버|카카오|모바일 앱|IT 서비스|AI 솔루션|AI 에이전트'),
]
ISSUERS = [
    ('식음료',r'^(?:투썸플레이스|동서식품|삼진어묵|bhc|스타벅스|파리바게뜨|오뚜기|농심|빙그레)[,· ]'),
    ('IT·플랫폼',r'^(?:쿠팡이츠|배달의민족|배민|카카오맵)[,· ]'),
    ('유통·이커머스',r'^(?:롯데百|CU|GS25|세븐일레븐|이마트24?|롯데백화점|신세계百|SSG닷컴|아성다이소|쿠팡|홈플러스|트레이더스|현대홈쇼핑)[,· ]'),
    ('반도체·전자',r'LG디스플레이|삼성디스플레이|SK하이닉스|삼성전자|LG전자'),
    ('게임·콘텐츠',r'네이버웹툰|뮤즈엠|카카오게임즈|카카오엔터테인먼트'),
    ('건설·부동산',r'건설[, ]|토건[, ]'),
]
DESK_NAMES = {name for name,_ in SECTORS}


def business_sector(item):
    title = re.sub(r'^\[[^]]+\]\s*','',item['title'])
    for name, pattern in ISSUERS + SECTORS:
        if re.search(pattern,title,re.I):
            return name
    # Only a dedicated wire desk or a previously reviewed, specific label is a safe fallback.
    sector = item.get('sector','')
    if sector in DESK_NAMES and (item.get('curated') or item.get('_key') in DESKS):
        return sector
    return None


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
                            source=source,sector=DESKS.get(key,SEARCH.get(key,('',))[0]),
                            topic='',_key=key,_intro=intro))
    return stories


# An insight must identify a marketing question AND a finding, comparison or analysis.
# A campaign announcement on its own belongs to the advertiser's sector.
INSIGHT_BEATS = [
    ('광고 시장',r'광고\s*(?:비|시장|예산|지출)|경쟁\s*PT\s*시장|미디어\s*믹스'),
    ('효과·측정',r'ROAS|광고\s*(?:효과|효율|피로도|성과|측정)|캠페인\s*성과|브랜드\s*인지도|전환율|고객\s*행동'),
    ('미디어 이용',r'(?:OTT|숏폼|유튜브|넷플릭스|SNS|소셜미디어|미디어|동영상).{0,14}(?:이용|시청|사용률|점유율|이탈률)'),
    ('전략 분석',r'(?:브랜드|브랜딩|광고|마케팅|캠페인)\s*(?:전략|사례|분석|트렌드|인사이트|리포트)|트렌드 분석부터 광고'),
    ('소비자 행동',r'소비자?\s*(?:트렌드|행동|인식|조사|심리|선호)|구매\s*(?:결정|경로|행태|요인|전환)|고객 후기'),
]
INSIGHT_NOISE = re.compile(
    r'수상|대상 수|어워드|시상|선정|후원|성과 인정|광고대상|광고 대상|공모전|수료|행사 개최|포럼|논란|해명|의혹|'
    r'강연|특강|세미나|협약|교육|채용|행사 성료|목표가|주가|실적|기탁|정당|의회|국감|정치|선거|장관상|사회공헌|'
    r'페이백|리베이트|모닝 인사이트|영업익|유튜버|무료 체험|수확|겨냥한|아카데미|산학|참가자|발탁|모집|혜택|매출|설명회|신제품|출시|론칭|오픈|신상품')
EVIDENCE = re.compile(
    r'분석|조사|전망|리포트|보고서|연구|트렌드\s*(?:전략|키워드|변화)|마케팅 트렌드|인사이트|데이터|'
    r'비교|차이|어떻게|왜 |비결|악순환|[0-9]+가지|통했다|변화|바뀐다|줄고|증가|감소|차지|점유율|'
    r'비중|급증|성장|이탈|최적화|수준|달라진|[0-9]+(?:[.][0-9]+)?\s*(?:%|배|조\s*원|억\s*달러)|명 중')


def marketing_insight(title):
    if INSIGHT_NOISE.search(title) or not EVIDENCE.search(title):
        return
    for topic,pattern in INSIGHT_BEATS:
        if re.search(pattern,title,re.I):
            return topic


def classify(item):
    title, intro, key = item['title'], item.get('_intro',''), item.get('_key','')
    if BLOCK.search(title.removeprefix('[기고]')):
        return
    sector = item['sector']
    # OOH is a market watch, including international media formats and regulation.
    if (MEDIA.search(title) or (key in ('mad','brand','112') and MEDIA.search(intro))
            or (not key and sector=='옥외광고' and (item.get('curated') or item['source']=='동아일보'))):
        if re.search('온정|지부,|옥외광고대상전 전국|저소득|김장|전달식|불우|장학생|장학금|자원봉사|복지|취약계층|사랑의|정비|대청소|송년회|지부장|모금|재능기부',title):
            return
        topic = '매체 동향'
        if re.search('가이드|조례|규제|법안|법률|기준|허용|제도',title):
            topic = '정책·규제'
        elif re.search('캠페인|광고대상|수상|파사드|전시|상영|집행',title):
            topic = '집행 사례'
        elif re.search('데이터|기술|솔루션|측정|AI|프로그램매틱',title):
            topic = '기술·측정'
        return '옥외광고',topic
    insight = marketing_insight(title)
    if insight:
        return '광고·마케팅',insight
    if sector=='광고·마케팅':
        sector = ''
    if NO_LEAD.search(title) or title.startswith('[기고]'):
        return
    if item.get('curated') and sector and item['topic']:
        desk = business_sector(item)
        return (desk,item['topic']) if desk else None
    official = key in OFFICIAL or item['source'] in {DIRECT[k][0] for k in OFFICIAL}
    domestic = official or LOCAL.search(title)
    if (not official and FOREIGN.search(title.split(',')[0])) or (not domestic and FOREIGN.search(title+' '+intro)):
        return
    local_event = '광화문' in (title+' '+intro) and re.search('팝업|체험|페스티벌|마켓|축제|캠페인|행사|전시',title)
    topic = '광화문 행사' if local_event else next((name for name, exp in EVENTS if re.search(exp,title)),None)
    if not topic:
        return
    if local_event and not (domestic or re.search('브랜드|기업|팝업|체험존',title)):
        return
    # A company newsroom, Korean brand, or local issuer in the dateline is stronger
    # evidence than the language of a translated release or a search query.
    local_wire = key in DESKS and re.match(r'^[가-힣]{2,5}--\(뉴스와이어\)--',intro)
    named = re.search(r'^[가-힣A-Za-z0-9·&.]{2,14}[,，]|[가-힣]{2,}(은행|카드|증권|생명|손해보험|제과|푸드|항공|건설|식품|제약|교육|게임즈|전자|백화점)', title)
    if not (domestic or local_wire or local_event or named or
            (key in ('mad','brand') and re.search(r'기업\s*\d+주년|\[K-AD\]',title))):
        return
    if sector=='옥외광고':
        return
    desk = business_sector(item)
    return (desk,topic) if desk else None


def signature(s):
    title = re.sub(r'^\[[^]]+\]', '', s['title']).lower()
    title = title.replace(chr(96),"'").replace("패스 오브 엑자일","poe ").replace("아성다이소","다이소")
    words = set(re.findall('[가-힣a-z0-9]{2,}',title))
    words -= set('개관 견본주택 모델하우스 분양 신규매장 기획전 한정판 캠페인 신상품 사전예약 정식출시 서비스출시 체험존 겨울 여름 프리미엄 선보여 오픈 기념행사 고객 대상 확대 강화 출시 국내 최초 기념 신제품 행사 제품 단독 서비스 사전 브랜드 신규 새로운 공개 시작 캠페인 모델 광고 팝업스토어 발탁 개최 오픈 정식 할인 이벤트 프로모션 2026 2027 옥외광고 디지털 연말 연말연시 새해 시즌 홀리데이 플래그십 스토어 컴백 내년 확정 글로벌 진행 선물 출시한다 오는 크리스마스 판매 시작 프로모션'.split())
    compact = re.sub('[^가-힣a-z0-9]', '',title)
    trigrams = {compact[i:i+3] for i in range(len(compact)-2)}
    products = set(re.findall(r'''[‘“"']([^’”"']{2,32})[’”"']''',title))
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
        shared = common - brands - old_brands - set('출시한 신규 선봬 오픈 신작 상품 진행 시리즈 진행한다 고객 혜택 용품 패키지 세트 기념 할인 참여 브랜드 기획 겨냥 첫선'.split())
        if same_topic and '기획전' in title and '기획전' in old and (shared or any(
                len(w)>=2 and w in old and w not in brands for w in words-brands-{'진행','시리즈','입문','제공'})):
            return True
    if brands & old_brands and '기획전' in title and '기획전' in old and any(
            len(w)>=2 and w in title and w not in old_brands for w in terms-{'진행','시리즈','입문','제공'}):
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
        score += {'광화문 행사':40, '사전예약':24, '팝업·체험':20, '브랜드·캠페인':19,
                  '기념일':17, '신규 오픈':15, '신제품·서비스':12, '시즌·프로모션':4}.get(topic,0)
        if LOCAL.search(title) or item['source'] in {DIRECT[key][0] for key in OFFICIAL}:
            score += 10
        if re.search(r'창립|창사|전국|국내 최초|최초 공개|리브랜딩|첫 공개|단독|CES\b|월드컵|올림픽',title):
            score += 10
        if re.search(r'예고|예정|앞두|내달|내년|사전\s*(예약|계약|등록)|\d+일.{0,10}(?:출시|시작|오픈|개막)',title):
            score += 10
        if re.search(r'해외 전용|(?:일본|미국|유럽|중국|인도|브라질)(?:에서?|서| 시장)? (?:출시|론칭|진출)',title):
            score -= 15
    # Media launches and research retain value longer than time-sensitive promotions.
    horizon,decay = {'옥외광고':(168,.26),'광고·마케팅':(96,.36)}.get(desk,(72,.48))
    return min(60,score) - age*decay - max(0,age-horizon)*.75, published


def select(incoming, previous, now):
    candidates = []
    for story in incoming + previous:
        date = datetime.fromisoformat(story['date'])
        if date > now or date < now-timedelta(days=21):
            continue
        result = classify(story)
        if not result:
            continue
        sector,topic = result
        if sector not in ('옥외광고','광고·마케팅') and date < now-timedelta(days=10):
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
    for label,keys in [('search',SEARCH),('media',DIRECT),('wire',DESKS)]:
        if not healthy.intersection(keys):
            print('::warning::No fresh headlines from '+label)
    if len(incoming)<6 or len(healthy)<3:
        raise SystemExit('Too few fresh items. Retaining the previous edition.')
    previous = json.loads(OUTPUT.read_text(encoding='utf8'))['stories'] if OUTPUT.exists() else []
    selected = select(incoming,previous,now)
    if not selected:
        raise SystemExit('No suitable stories. Retaining the previous edition.')
    print('Publishers:',len({s['source'] for s in selected}),Counter(s['sector'] for s in selected))
    edition = dict(updated=now.isoformat(timespec='seconds'),stories=selected)
    OUTPUT.write_text(json.dumps(edition,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(len(selected),'stories from',sum(bool(f) for f in feeds),'feeds')


if __name__ == '__main__':
    main()

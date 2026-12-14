import unittest
from datetime import datetime, timedelta
from scripts.newsroom import parse, select, KST

NOW = datetime(2026,12,13,11,tzinfo=KST)


def record(title, key='mad', url='', source='', days=0, intro=''):
    url = url or 'https://www.madtimes.co.kr/'+title[:12]
    xml = f"""<rss><channel><item><title>{title}</title><link>{url}</link>
    <pubDate>{NOW-timedelta(days=days)}</pubDate><source>{source}</source>
    <description>{intro}</description></item></channel></rss>"""
    return parse(key,xml.encode())


class Stories(unittest.TestCase):
    def test_curation(self):
        incoming = (record('광화문 옥외광고 상영') + record('삼성전자 창립 50주년 기념 행사')
                    + record('기아, 신차 출시',days=11) + record('옥외광고 신규 매체',days=22))
        items = select(incoming,incoming,NOW)
        self.assertEqual(len(items),2)
        self.assertEqual({s['topic'] for s in items},{'집행 사례','기념일'})
        self.assertEqual(select([],items,NOW),items)
        self.assertFalse(record('한글 뉴스',url='https://www.madtimes.co.kr.invalid.example/x'))
        with self.assertRaises(ValueError):
            parse('mad',b'<!DOCTYPE x><rss/>')

    def test_only_actionable(self):
        for title in ['국내 기업 실적 전망','삼성전자, 신제품 출시 후 매출 돌파',
                      '옥외광고협회 지역에 온정 전해','봉사단체 창립 20주년 기념식',
                      '중국차 지커, 한국 출시','자선단체, 기부 캠페인 시작','기아 신차 출시설']:
            with self.subTest(title=title):
                items = record(title,'101','https://www.newswire.co.kr/item')
                self.assertTrue(items)
                self.assertFalse(select(items,items,NOW))
        for title,sector in [('기아, 신차 사전계약 시작','자동차·모빌리티'),
                             ('신한은행, 청년 적금 출시','금융'),
                             ('LG전자, 광화문 팝업스토어 오픈','반도체·전자'),
                             ('해외 DOOH 성과 측정 기술','옥외광고'),
                             ('서울 옥외광고물 규제 완화','옥외광고')]:
            with self.subTest(title=title):
                self.assertEqual(select(record(title),[],NOW)[0]['sector'],sector)

    def test_advertiser_desks(self):
        for title,expected in [
            ('LG디스플레이, 휴머노이드용 디스플레이 첫 공개','반도체·전자'),
            ('코오롱베니트, 제조AX 플랫폼 출시','IT·플랫폼'),
            ('두산로보틱스, 협동로봇 신제품 출시','로봇·기계장비'),
            ('한화, 태양광 배터리 신제품 출시','에너지·화학'),
            ('네이버페이, 머니카드 한정판 출시','금융'),
            ('세븐일레븐, 와인 팝업스토어 개최','유통·이커머스'),
            ('카카오게임즈, 신작 게임 정식 출시','게임·콘텐츠'),
            ('SKT, 신규 AI 요금제 출시','통신·네트워크'),
            ('대우건설, 반도체클러스터 아파트 견본주택 개관','건설·부동산'),
            ('카카오맵, 광화문 마켓 전용 지도 서비스 출시','IT·플랫폼'),
            ('광화문 KT 빌딩 미디어월 공개','옥외광고')]:
            item = record(title)[0]
            with self.subTest(title=title):
                self.assertEqual(select([item],[],NOW)[0]['sector'],expected)
                item.update(curated=True,sector='산업',topic='신제품·서비스')
                self.assertEqual(select([],[item],NOW)[0]['sector'],expected)
        unknown = record('기업 50주년 기념 행사')[0]
        for sector in ['산업','기업 소식']:
            unknown.update(curated=True,sector=sector,topic='기념일')
            self.assertFalse(select([],[unknown],NOW))
        self.assertFalse(select(record('브랜드, 팝업스토어 오픈'),[],NOW))

    def test_cross_source(self):
        lead = '삼성전자, 스마트 냉장고 신제품 출시'
        index = record(lead+' - 경제지','g_ict','https://news.google.com/rss/articles/article123','경제지')
        self.assertEqual((index[0]['title'],index[0]['source']),(lead,'경제지'))
        self.assertFalse(record(lead,'g_ict','https://news.google.com/other','경제지'))
        official = record(lead,'samsung','https://news.samsung.com/kr/a')
        other = record('삼성전자, 신형 휴대폰 공개 및 사전예약','samsung','https://news.samsung.com/kr/b')
        items = select(index+official+other,[],NOW)
        self.assertEqual(len(items),2)
        self.assertEqual({s['source'] for s in items},{'삼성전자 뉴스룸'})
        self.assertFalse(any('_intro' in s for s in items))

    def test_same_issue_and_distinct_projects(self):
        issues = record("KT, 신규 브랜드 '냅냅' 정식 출시")+record('더 많은 포인트…KT 냅냅 정식 출시')
        self.assertEqual(len(select(issues,[],NOW)),1)
        projects = record('대우건설, 서울 푸르지오 견본주택 개관')+record('롯데건설, 부산 롯데캐슬 견본주택 개관')
        self.assertEqual(len(select(projects,[],NOW)),2)

    def test_marketing_is_research_only(self):
        for title,topic in [('광고비 전망…디지털 비중 70%','광고 시장'),
                            ('ROAS 분석…광고 효율 최적화 방법','효과·측정'),
                            ('2027년 한국 소비자 트렌드 조사','소비자 행동'),
                            ('숏폼 이용률 70%…이용 시간 증가','미디어 이용'),
                            ('국내 브랜드 마케팅 전략 분석','전략 분석')]:
            item = select(record(title),[],NOW)[0]
            self.assertEqual((item['sector'],item['topic']),('광고·마케팅',topic))
        for title in ['하림, 신규 광고 캠페인 전개','캠프하이브, AI 플랫폼 출시',
                      '광고 효과 인정받아 대상 수상','홍보 행사 개최','마케팅 전략 세미나']:
            self.assertFalse(any(s['sector']=='광고·마케팅' for s in select(record(title),[],NOW)))
        self.assertEqual(select(record('옥외광고 시장 규모 분석'),[],NOW)[0]['sector'],'옥외광고')

    def test_priority_by_desk(self):
        from scripts.newsroom import importance
        def rank(title,sector,topic,days=0,publishers=('A',)):
            data = {'title':title,'sector':sector,'topic':topic,'source':'A',
                    'date':(NOW-timedelta(days=days)).isoformat()}
            return importance(data,NOW,set(publishers))
        self.assertGreater(rank('광화문 신규 DOOH 매체 추가','옥외광고','매체 동향',1),
                           rank('옥외광고물 가이드북 발간','옥외광고','정책·규제'))
        self.assertGreater(rank('국내 광고 효과 조사, 구매 전환율 35% 증가','광고·마케팅','효과·측정',1),
                           rank('글로벌 마케팅 트렌드 전망','광고·마케팅','전략 분석'))
        self.assertGreater(rank('삼성전자 광화문 팝업 예정','반도체·전자','광화문 행사',1),
                           rank('앱 할인 기획전','반도체·전자','시즌·프로모션'))
        self.assertLess(rank('삼성전자 광화문 팝업 예정','반도체·전자','광화문 행사',5),
                        rank('앱 할인 기획전','반도체·전자','시즌·프로모션'))
        story = ('신제품 출시','로봇·기계장비','신제품·서비스')
        self.assertGreater(rank(*story,publishers=('A','B')),rank(*story))
        self.assertEqual(rank(*story,publishers=('A','A')),rank(*story))

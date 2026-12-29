import unittest
from datetime import datetime, timedelta
from scripts.newsroom import parse, select, KST, CATEGORIES

NOW = datetime(2026,12,13,11,tzinfo=KST)


def record(title, key='mad', url='', source='', days=0, intro=''):
    url = url or 'https://www.madtimes.co.kr/'+title[:12]
    xml = f"""<rss><channel><item><title>{title}</title><link>{url}</link>
    <pubDate>{NOW-timedelta(days=days)}</pubDate><source>{source}</source>
    <description>{intro}</description></item></channel></rss>"""
    return parse(key,xml.encode())


class Stories(unittest.TestCase):
    def test_only_three_categories(self):
        self.assertEqual(CATEGORIES, ('옥외광고','광고·마케팅','AI'))
        old = record('기아, 신차 사전계약 시작')[0]
        old.update(curated=True, sector='자동차·모빌리티', topic='신제품·서비스')
        incoming = (record('광화문 옥외광고 상영') + record('광고 효과 분석 보고서')
                    + record('카카오, 업무용 AI 비서 공개') + record('삼성전자 창립 50주년 기념 행사')
                    + record('사용자 맞춤형 AI 모델 공개',days=11) + record('옥외광고 신규 매체',days=22))
        items = select(incoming,[old],NOW)
        self.assertEqual(len(items),3)
        self.assertEqual({s['sector'] for s in items},set(CATEGORIES))
        self.assertEqual(select([],items,NOW),items)
        self.assertFalse(record('한글 뉴스',url='https://www.madtimes.co.kr.invalid.example/x'))
        with self.assertRaises(ValueError):
            parse('mad',b'<!DOCTYPE x><rss/>')

    def test_routing(self):
        for title,sector in [('광화문 KT 빌딩 미디어월 공개','옥외광고'),
                             ('해외 DOOH 성과 측정 기술','옥외광고'),
                             ('서울 옥외광고물 규제 완화','옥외광고'),
                             ('AI 기반 옥외광고 효과 측정','옥외광고'),
                             ('네이버 AI 쇼핑광고 이용한 판매자, 광고전환 매출 125% 많아','광고·마케팅'),
                             ('AI 광고 효과 조사…구매전환율 2배','광고·마케팅'),
                             ('AI 검색 시대, 디지털 PR의 중요성이 커지는 이유','광고·마케팅')]:
            with self.subTest(title=title):
                self.assertEqual(select(record(title),[],NOW)[0]['sector'],sector)
        for title,topic in [('카카오, AI 비서 시범 서비스 개시','에이전트'),
                            ('생성형 AI 영상 제작 도구 공개','콘텐츠 제작'),
                            ('오픈AI, 새 언어모델 발표','모델·연구'),
                            ('인공지능 기본법 시행','정책·규제'),
                            ('앤스로픽, 클로드 검색 기능 업데이트','도구·서비스'),
                            ('CJ, 인공지능 도입으로 생산성 개선','도입·활용')]:
            with self.subTest(title=title):
                item = select(record(title),[],NOW)[0]
                self.assertEqual((item['sector'],item['topic']),('AI',topic))

    def test_no_unrelated_headlines(self):
        for title in ['국내 기업 실적 전망','삼성전자, 신제품 출시 후 매출 돌파',
                      '옥외광고협회 지역에 온정 전해','봉사단체 창립 20주년 기념식',
                      '중국차 지커, 한국 출시','기아 신차 출시설','신한은행, 청년 적금 출시',
                      'LG전자, 광화문 팝업스토어 오픈','고병원성 AI 방역 기술 도입',
                      '글로벌 AI 모델 기업 ETF 출시','AI 영상 공모전 수상','AI 에이전트 기업 주가 급등']:
            with self.subTest(title=title):
                self.assertFalse(select(record(title),[],NOW))

    def test_cross_source(self):
        lead = '삼성전자, 업무용 AI 에이전트 공개'
        index = record(lead+' - 경제지','g_ai_tools','https://news.google.com/rss/articles/article123','경제지')
        self.assertEqual((index[0]['title'],index[0]['source']),(lead,'경제지'))
        self.assertFalse(record(lead,'g_ai_tools','https://news.google.com/other','경제지'))
        official = record(lead,'samsung','https://news.samsung.com/kr/a')
        other = record('삼성전자, 의료 AI 에이전트 공개','samsung','https://news.samsung.com/kr/b')
        items = select(index+official+other,[],NOW)
        self.assertEqual(len(items),2)
        self.assertEqual({s['source'] for s in items},{'삼성전자 뉴스룸'})
        self.assertFalse(any('_intro' in s for s in items))

    def test_preserve_editorial_context(self):
        story = record('카카오 쇼핑 서비스 사용 패턴 변화')[0]
        story.update(curated=True,sector='광고·마케팅',topic='소비자 행동')
        self.assertEqual(select([dict(story,curated=False)],[story],NOW)[0]['topic'],'소비자 행동')
        old = record('카카오 AI 비서 공개')[0]
        old.update(curated=True,sector='IT·플랫폼',topic='신제품·서비스')
        self.assertEqual(select([],[old],NOW)[0]['sector'],'AI')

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
        story = ('카카오, AI 에이전트 공개','AI','에이전트')
        self.assertGreater(rank(*story),rank('해외 AI 도구 동향','AI','도구·서비스'))
        self.assertGreater(rank(*story),rank(*story,days=5))
        self.assertGreater(rank(*story,publishers=('A','B')),rank(*story))
        self.assertEqual(rank(*story,publishers=('A','A')),rank(*story))

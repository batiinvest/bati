// kr-backlog.js — RESEARCH '주요 수주잔고' 페이지 (12-13)
// [원본] 태린이아빠 Market Dashboard v11.85 '주요수주잔고' — 관리자가 올린 원저자 엑셀 「카페라떼 회원용 일정 및 수주잔고」
//   '주요수주잔고' 시트의 그림(PNG) 26개(12-10 판 — 10-11 판은 29개)를 엑셀 배치 순서대로 3열로 보여 준다
//   ('총 N개 그래프 · 엑셀 배치 순서', 재계산 없음). 그림에 숫자 라벨은 없다(막대만).
// [여기] 올린 그림 대신 우리 값으로 그린다(사용자 결정 12-12): 원저자 '수주잔고' 시트 130곳(10-11 판) + 12-10 판 그림에
//   새로 나온 3곳(티엘비 · 와이씨 · 한국피아이엠 — 시트를 못 봐 표 맨 끝, 업종 · 제품은 우리 종목 정보)의 분기 말 수주잔고를
//   DART 정기보고서 '매출 및 수주상황'에서 모은 dart_segment_revenue(collect_backlog.py, 매일 20:20)로.
//   단위(원 · 천원 · 백만원 · 억원 · 달러)와 메모(피엔티 누적 수주 · 하이록코리아 · 태광 수주총액 기준)는 원저자 시트를 따르고,
//   그림 아래에 시트처럼 130곳 표(분기별 · 전분기 · 전년동분기)를 둔다 — 줄을 누르면 그 회사 그림을 펼친다.
//   원저자 값과 다른 칸(원저자 쪽 단위 실수 · 기준 바뀜 · 옮겨 적기 실수 등, 12-13 대조)은 기억 peer_backlog_compare —
//   그중 단위 실수로 보이는 5곳 · 기준을 바꾼 11곳(82칸)은 사용자 결정으로 원저자 값을 쓴다 — 그 기준을 계속 쓰는 4곳
//   (한전KPS · SNT에너지 · 삼성E&A · 이노스페이스)은 수집기가 그 분기부터 원저자 기준으로 따로 모으고(backlog_author,
//   사용자 결정 12-13 "원저자 기준으로" — 3Q26부터도), 나머지 51칸은 고정 표 KB_AUTHOR.
//   원저자 값 뒤 분기가 끊기지 않게(사용자 결정 12-15 "고쳐줘"): 원저자 기준 4곳은 그 기준 표가 없는 분기를 빈칸으로
//   (KB_BASIS_FROM — SNT에너지 3Q26), 단위 실수 2곳(AP위성 · HB테크놀러지)은 3Q26부터도 같은 배수로 이어 적는다(KB_SLIP).
// 데이터: dart_segment_revenue — backlog_total(백만원) · backlog_native(외화 원래 금액, 천 단위) · order_q(분기 수주총액)
//   · order_ytd(누적 수주총액 — 저스템 2Q26~, KB_SEG_FROM) · order_total(누적 수주)
//   · backlog_author(원저자 기준 값, 백만원 — 위 4곳, 그 기준 표가 없는 분기는 없음 → 화면은 빈칸, KB_BASIS_FROM)
//   · exact_won(같은 칸의 원 단위 값, category = 위 segment — 원저자 단위가 천원 · 원인 15곳은 백만원 반올림 끝자리까지 이것으로)
// 의존: config.js (sb, fetchAllPages, escapeHtml, escAttr, chartTheme, SERIES_PAL), Chart.js
// ⚠️ 회사를 더하거나 빼면 backend collect_backlog.py AUTHOR_CODES · BASIS도 같이 고친다(원저자 기준 4곳은 AUTHOR_BASIS = KB_BASIS_FROM).

const KB = {
  val: null,       // {코드: {key: 원저자 단위 값}} — key = 연도 × 10 + 분기(20204 = 4Q20)
  keys: [],        // 4Q20 → 최신 분기
  charts: [],
  open: null,      // 표에서 펼친 회사
  big: null,
};

// 원저자 '수주잔고' 시트 130곳, 시트 순서 — [코드, 종목명, 업종, 주요생산제품, 단위(원저자 표기)]
const KB_LIST = [
  ['217820', '원익피앤이', 'IT가전', '조립 및 설비제작', '억원'],
  ['137400', '피엔티', 'IT가전', '조립 및 설비제작', '백만원'],
  ['108230', '톱텍', 'IT가전', 'FA', '백만원'],
  ['282880', '코윈테크', 'IT가전', '2차전지 공정자동화', '백만원'],
  ['222080', 'SFA넥셀', 'IT가전', '조립 및 설비제작', '원'],
  ['382840', '원준', 'IT가전', '2차전지 열처리 장비', '억원'],
  ['372170', '윤성에프앤씨', 'IT가전', '2차전지 믹싱장비', '백만원'],
  ['126700', '하이비젼시스템', 'IT하드웨어', '카메라모듈 검사장비', '백만원'],
  ['218410', 'RFHIC', 'IT하드웨어', '전력 증폭기', '천원'],
  ['161580', '필옵틱스', 'IT하드웨어', '레이저 응용 장비', '백만원'],
  ['264450', '유비쿼스', 'IT하드웨어', '유무선 인터넷 데이터 전송장비', '백만원'],
  ['140860', '파크시스템스', 'IT하드웨어', '원자현미경', '백만원'],
  ['230240', '에치에프알', 'IT하드웨어', '이동통신 중계시스템 제조', '백만원'],
  ['009470', '삼화전기', 'SSD', '전해콘덴서 + 그린캡', '백만원'],
  ['207940', '삼성바이오로직스', '건강관리', '바이오의약품 위탁 생산(CMO)', '백만불'],
  ['053030', '바이넥스', '건강관리', '바이오의약품 위탁 생산(CMO)', '천원'],
  ['237690', '에스티팜', '건강관리', '원료의약사업', '천 USD'],
  ['006360', 'GS건설', '건설,건축관련', '국내외 건축, 토목, 플랜트, 주택 등', '백만원'],
  ['375500', 'DL이앤씨', '건설,건축관련', '국내외 건축, 토목, 플랜트, 주택 등', '백만원'],
  ['344820', '케이씨씨글라스', '건설,건축관련', '자동차유리, 건축유리, PHC파일', '백만원'],
  ['007210', '벽산', '건설,건축관련', '단열재, 외장재, 천장재 등', '백만원'],
  ['317400', '자이에스앤디', '건설,건축관련', '디벨로퍼', '백만원'],
  ['014280', '금강공업', '건설,건축관련', '거푸집(판넬)', '백만원'],
  ['035890', '서희건설', '건설,건축관련', '토목 및 건축, 주택 공급업', '백만원'],
  ['045100', '한양이엔지', '건설,건축관련', '반도체/디스플레이 특수 유틸리티 설비 및 유지보수', '백만원'],
  ['010780', '아이에스동서', '건설,건축관련', '건설 및 요업, 콘크리트파일, 환경사업', '백만원'],
  ['079430', '현대리바트', '건설,건축관련', '가정용, 사무용, 빌트인 가구', '백만원'],
  ['018310', '삼목에스폼', '건설,건축관련', '거푸집(판넬)', '백만원'],
  ['229640', 'LS에코에너지', '기계', '전력케이블', '백만원'],
  ['060370', 'LS마린솔루션', '기계', '해저케이블', '억원'],
  ['056190', 'SFA', '기계', '클린, 자동화 물류시스템', '백만원'],
  ['017800', '현대엘리베이터', '기계', '건설기계', '백만원'],
  ['034020', '두산에너빌리티', '기계', '발전설비 제작(원자력, 화력 등)', '억원'],
  ['100090', 'sk오션플랜트', '기계', '풍력타워', '백만원'],
  ['112610', '씨에스윈드', '기계', '풍력타워', '백만USD'],
  ['007660', '이수페타시스', '기판', '인쇄회로기판(PCB)', '백만원'],
  ['353200', '대덕전자', '기판', 'pcb', '억원'],
  ['340570', '티앤엘', '건강관리', '창상피복재', '백만원'],
  ['222800', '심텍', '기판', 'pcb', '천usd'],
  ['007810', '코리아써키트', '기판', 'pcb', '백만원'],
  ['255440', '야스', '디스플레이', 'OLED 증착원 및 증착 시스템', '백만원'],
  ['238490', '힘스', '디스플레이', 'OLED Mask 인장기', '백만원'],
  ['265520', 'AP시스템', '디스플레이', 'AMOLED 제조장비', '백만원'],
  ['297890', 'HB솔루션', '디스플레이', '초정밀 측정장비', '백만원'],
  ['078150', 'HB테크놀러지', '디스플레이', 'AOI 검사장비 등', '천원'],
  ['040910', '아이씨디', '디스플레이', 'HDP Etcher, Asher', '백만원'],
  ['171090', '선익시스템', '디스플레이', '증착장비', '백만원'],
  ['141000', '비아트론', '디스플레이', '열처리 장비', '백만원'],
  ['083930', '아바코', '디스플레이/2차전지', '디스플레이', '백만원'],
  ['083310', '엘오티베큠', '반도체', '건식진공펌프', '백만원'],
  ['110990', '디아이티', '반도체', 'AOI Solution, LASER Solution', '백만원'],
  ['089030', '테크윙', '반도체', 'Handler', '백만원'],
  ['053080', '케이엔솔', '반도체', '클린룸', '백만원'],
  ['011930', '신성이엔지', '반도체', '클린룸', '천원'],
  ['241790', '오션브릿지', '반도체', '소재 + CESS 장비', '억원'],
  ['039440', '에스티아이', '반도체', '화학물질중앙공급장치(C.C.S.S)', '천원'],
  ['417840', '저스템', '반도체', '화학물질중앙공급장치(C.C.S.S)', '백만원'],
  ['064290', '인텍플러스', '반도체', '3D/2D 자동외관검사장비', '백만원'],
  ['079370', '제우스', '반도체', '세정장비', '백만원'],
  ['092870', '엑시콘', '반도체', '세정장비', '백만원'],
  ['232680', '라온로보틱스', '반도체', '반도체 제조라인에서 Wafer를 이송하는 반도체 로봇 및 자동화 모듈', '백만원'],
  ['080220', '제주반도체', '반도체', '위탁생산', '(단위 : US$1,000)'],
  ['000990', 'DB하이텍', '반도체', '위탁생산', 'K$'],
  ['064760', '티씨케이', '반도체', '솔리드 sic', '억원'],
  ['036930', '주성엔지니어링', '반도체', 'CVD, ALD 장비', '백만원'],
  ['084370', '유진테크', '반도체', 'LPCVD, Plasma 장비', '천원'],
  ['095610', '테스', '반도체', 'PE-CVD, Gas Etch', '백만원'],
  ['348210', '넥스틴', '반도체', '반도체 전공정용 패턴 결함 검사 장비', '백만원'],
  ['003160', '디아이', '반도체', '반도체 검사장비', '백만원'],
  ['036200', '유니셈', '반도체', 'SCRUBBER, Chiler', '천원'],
  ['083450', 'GST', '반도체', 'SCRUBBER, Chiler', '억원'],
  ['281820', '케이씨텍', '반도체', '연마(CMP) 장비, 연마 소재(Slurry)', '천원'],
  ['240810', '원익IPS', '반도체', 'PE-CVD, ALD, Diffusion Thermal System', '백만원'],
  ['131290', '티에스이', '반도체', '프로브카드 등', '백만원'],
  ['420770', '기가비스', '반도체', '우주 등', '백만원'],
  ['064350', '현대로템', '방산', '철도', '억원'],
  ['474610', 'RF시스템즈', '방산', '전력 증폭기', '백만원'],
  ['047810', '한국항공우주', '방산', '방산', '억원'],
  ['079550', 'LIG디펜스앤에어로스페이스', '방산', '방산', '억원'],
  ['012450', '한화에어로스페이스', '방산', '방산', '백만원'],
  ['099320', '쎄트렉아이', '산업재', '위성', '억원'],
  ['211270', 'AP위성', '산업재', '위성', '천원'],
  ['189300', '인텔리안테크', '산업재', '안테나등', '백만원'],
  ['295310', '에이치브이엠', '산업재', '우주 등', '백만원'],
  ['462350', '이노스페이스', '산업재', '발사서비스', 'USD 1000'],
  ['475150', 'SK이터닉스', '산업재', '발전 EPC공사', '백만원'],
  ['082920', '비츠로셀', '산업재', '일차전지', '백만원'],
  ['051600', '한전KPS', '산업재', '발전정비', '백만원'],
  ['272210', '한화시스템', '상사,자본재', '방산', '백만원'],
  ['370090', '퓨런티어', '소프트웨어', '자율주행 카메라모듈', '백만원'],
  ['298830', '슈어소프트테크', '소프트웨어', '자율주행', '백만원'],
  ['307950', '현대오토에버', '소프트웨어', '자동차 및 자율주행', '억원'],
  ['058970', '엠로', '소프트웨어', '생성형 AI 등', '천원'],
  ['315640', '딥노이드', '의료', '의료 ai', '백만원'],
  ['328130', '루닛', '의료', '의료 ai', '천원'],
  ['338220', '뷰노', '의료', '의료 ai', '백만원'],
  ['082740', '한화엔진', '자본재', '선박엔진', '억원'],
  ['077970', 'STX엔진', '자본재', '선박엔진', '억원'],
  ['071970', 'HD현대마린엔진', '자본재', '선박엔진', '백만원'],
  ['443060', 'HD현대마린솔루션', '자본재', '칭환경개조', '백만원'],
  ['306200', '세아제강', '자본재', '강관', '백만원'],
  ['013030', '하이록코리아', '자본재', '피팅벨브', '백만원'],
  ['044490', '태웅', '자본재', '단조', '백만원'],
  ['014620', '성광벤드', '자본재', '피팅벨브', '천원'],
  ['100840', 'SNT에너지', '자본재', '보일러', '천원'],
  ['294090', '이오플로우', '건강관리', '웨어러블 인슐린 펌프', '백만원'],
  ['059090', '미코', '자본재', '보일러', '백만원'],
  ['028050', '삼성E&A', '자본재', '보일러', '억원'],
  ['108380', '대양전기공업', '자본재', '선박조명등', '백만원'],
  ['083650', '비에이치아이', '자본재', 'HRSG', '백만원'],
  ['023160', '태광', '자본재', '피팅벨브', '천원'],
  ['119850', '지엔씨에너지', '자본재', '', '억원'],
  ['000500', '가온전선', '전력기기', '전력 송배전 관련 기기 및 시스템', '백만원'],
  ['001440', '대한전선', '전력기기', '전력선 및 통신선 등', '백만원'],
  ['006260', 'LS', '전력기기', '전선, 일렉트릭, 엠트론 등', '억원'],
  ['267260', 'HD현대일렉트릭', '전력기기', '변압기 등', '백만원'],
  ['010120', 'LS ELECTRIC', '전력기기', '전력 송배전 관련 기기 및 시스템', '억원'],
  ['103590', '일진전기', '전력기기', '전선업', '천USD'],
  ['062040', '산일전기', '전력기기', '변압기 등', '백만원'],
  ['033100', '제룡전기', '전력기기', '변압기 등', '백만원'],
  ['298040', '효성중공업', '전력기기', '', '백만원'],
  ['017960', '한국카본', '조선', 'LNG 운반선 화물창의 핵심 부품인 INSULATION PANEL', '천USD'],
  ['042660', '한화오션', '조선', '조선', '백만원'],
  ['010140', '삼성중공업', '조선', '조선', '억원'],
  ['329180', 'HD현대중공업', '조선', '조선', '백만원'],
  ['009540', 'HD한국조선해양', '조선', '조선', '백만원'],
  ['066130', '하츠', '화장품,의류,완구', '레인지후드', '백만원'],
  ['035150', '백산', '화장품,의류,완구', '합성피혁', '백만원'],
  ['033500', '동성화인텍', '화학', '초저온보냉재 등', '백만원'],
  ['001390', 'KG케미칼', '화학', '비료', '백만원'],
  // 원본 12-10 판 그림에 새로 나온 3곳 — 원저자 12-10 판 시트를 못 봐 맨 끝, 업종 · 제품은 우리 종목 정보(companies),
  // 단위는 원본 막대 크기와 DART 값으로 맞춤(12-13)
  ['356860', '티엘비', '반도체', 'SSD Module / DRAM Module PCB', '억원'],
  ['232140', '와이씨', '반도체', '메모리 웨이퍼 테스터', '백만원'],
  ['448900', '한국피아이엠', '로봇', '내연기관 부품(터보차저, DCT변속기), IT 부품(스마트워치/스마트링), 자율주행 부품(카메라 모듈 케이스)', '천원'],
];
const KB_META = Object.fromEntries(KB_LIST.map(x => [x[0], x]));

// 원저자 '주요수주잔고' 시트 그림 26개 — 원본 앱 12-10 판(12-10 07:31 갱신, 사용자 결정 12-13 "12-10 판에 맞춰")의
// 엑셀 배치 순서(위 → 아래, 왼쪽 → 오른쪽). 10-11 판 29개에서 14곳 빠지고 11곳 들어옴.
const KB_GRAPHS = [
  '353200', '356860', '222800', '007810', '007660', '039440', '064290', '064760', '036930', '084370',
  '232140', '281820', '028050', '119850', '045100', '083450', '131290', '420770', '079370', '417840',
  '001440', '103590', '298040', '062040', '448900', '218410',
];

// 잔고 대신 다른 값을 적은 회사 — 수집기 BASIS와 같이(나머지는 backlog_total)
const KB_SEG = { '137400': 'order_total', '013030': 'order_q', '023160': 'order_q', '014620': 'order_q', '417840': 'order_q' };
// 원저자가 그 분기부터 다른 값을 적는 곳 — {코드: [분기 key, segment]}. 저스템: 원본 12-10 판이 2Q26부터 누적 수주총액
// (10-11 판 2Q26 31,032 → 90,584, 3Q26 110,505 — 수집기 order_ytd와 같음, 사용자 결정 12-13 "12-10 판에 맞춰")
const KB_SEG_FROM = { '417840': [20262, 'order_ytd'] };
const KB_NOTE = {
  '137400': '누적 수주 — 원저자 메모 「누적 수주상황임」',
  '013030': '분기 수주총액 — 원저자 메모 「수주총액기준」',
  '023160': '분기 수주총액 — 원저자 메모 「수주총액기준」',
  '014620': '분기 수주총액(원저자 값 기준)',
  '417840': '분기 수주총액(누적의 분기 차이) · 2Q26부터 누적 수주총액(원저자 12-10 판)',
  '298040': '중공업 부문 잔고(건설 부문 제외)',
  '064350': "'사업의 개요' 수주잔고",
};

// 사용자 결정(12-13 "원저자 값으로"): 원저자 엑셀과 다른 칸 중 단위 실수로 보이는 5곳 · 기간 중간에 기준을 바꾼 11곳은
// 원저자 값을 그대로 쓴다(원저자 단위 그대로 — 변환 없음, 원저자 10-11 사본). DB backlog_total은 DART 값 그대로라
// 동종비교 · 기업 비교엔 영향이 없고, 수집기(매일 20:20 · 재수집)는 이 표를 건드리지 않는다.
// 칸 목록 = 12-13 차이 목록 1 · 2절(기억 peer_backlog_compare) 중 수집기가 원저자 기준으로 못 모으는 칸(31칸은 backlog_author).
// 화면에 따로 표시하지 않는다(원본에 없는 표시 — 하려면 사용자에게 먼저).
const KB_AUTHOR = {
  '007210': { '4Q24': 1249689.17 },   // 벽산 — 단위 실수로 보임(DART 124,968 — 10배)
  '078150': { '1Q25': 6978500, '2Q25': 5059300, '3Q25': 6498400, '4Q25': 4117900, '1Q26': 3987600, '2Q26': 4539800 },   // HB테크놀러지 — 단위 실수로 보임(천원 칸에 DART 백만원 × 100 — 10분의 1)
  '315640': { '4Q22': 3766, '1Q23': 3669 },   // 딥노이드 — 단위 실수로 보임(DART 377 — 10배)
  '211270': { '4Q24': 36549611692, '1Q25': 36234566812, '2Q25': 28214042018, '3Q25': 25271360583, '4Q25': 24927573793, '1Q26': 24288135783, '2Q26': 18857401961 },   // AP위성 — 단위 실수로 보임(천원 칸에 원 단위 값 — 1,000배)
  '080220': { '1Q23': 175762 },   // 제주반도체 — 단위 실수로 보임(DART 16,788 — 약 10.5배)
  '034020': { '4Q20': 142934, '1Q21': 144077, '2Q21': 125797.14, '3Q21': 128203, '4Q21': 158395, '1Q22': 151723, '2Q22': 162557, '3Q22': 148857, '4Q22': 144033, '1Q23': 174110 },   // 두산에너빌리티 — 2023.1Q까지 지배회사(두산중공업) 행 — 2023.2Q~ 합계
  '010120': { '4Q20': 9323, '1Q21': 9336, '2Q21': 11201, '3Q21': 11195, '4Q21': 11534 },   // LS ELECTRIC — 2020~21 본사 표 + LS메탈 표 합 — 2022~ 본사
  '051600': { '2Q21': 100633, '3Q21': 93158, '4Q21': 88860 },   // 한전KPS — 2021은 부문 표의 다른 행(화력으로 보임). 2022~ '해외' 행은 backlog_author
  '028050': { '3Q23': 130910 },   // 삼성E&A — 2023.3Q 숫자 한 자리 차이(DART 133,910). 2025.3Q~ 본문 요약 표 '해외' 행은 backlog_author
  '009470': { '1Q23': 123823, '2Q23': 79885, '3Q23': 82866, '4Q23': 109279, '1Q24': 125201, '2Q24': 109115, '3Q24': 72072 },   // 삼화전기 — 2023.1Q~2024.3Q 본사 + 자회사 3곳 표를 통화 환산 없이 합
  '006360': { '3Q22': 48684703, '4Q22': 40345213 },   // GS건설 — 2022 하반기 자회사 표(GS Inima 해외 · 자이에스앤디 민간)
  '137400': { '2Q21': 604485, '3Q21': 827609, '4Q21': 904335 },   // 피엔티 — 2021 회사 표 + 종속회사 표 합
  '001390': { '3Q21': 17489, '4Q21': 23729 },   // KG케미칼 — 2021 하반기 부문 소계(철골 등)
  '340570': { '4Q20': 5819 },   // 티앤엘 — 해외 표만(DART 국내 819 + 해외 5,819)
};

// 사용자 결정(12-15 "고쳐줘"): 원저자 단위 실수가 2Q26까지 이어진 2곳은 3Q26부터도 같은 배수로 이어 적는다 —
// 원저자 칸(KB_AUTHOR) 첫 분기부터 DART 값 × 배수(원저자 칸은 그 위에 원저자 값 그대로). 안 하면 표의 전분기 칸이
// AP위성 −99.9% · HB테크놀러지 +757%로 보인다(실제 DART −31.9% · −14.3%). 원저자가 단위를 고쳐 적으면 두 표에서 같이 뺀다.
const KB_SLIP = {
  '211270': 1000,   // AP위성 — 천원 칸에 원 단위 값(= exact_won 원 값 그대로)
  '078150': 0.1,    // HB테크놀러지 — 천원 칸에 DART 백만원 × 100
};
// 원저자 기준을 계속 쓰는 4곳(수집기 AUTHOR_BASIS와 같이) — 그 분기부터 원저자 기준 값(backlog_author)이 없는 분기는
// DART 합계로 바꾸지 않고 빈칸(사용자 결정 12-15 "고쳐줘" — SNT에너지 3Q26: 주요 계약 표가 공시에 없어 합계로 바꾸면 +94%)
const KB_BASIS_FROM = { '051600': 20221, '100840': 20253, '028050': 20253, '462350': 20252 };

// 원저자 단위 → 값 = 저장값 × f (원화는 백만원, 달러는 천 달러로 저장)
function kbUnit(u) {
  const s = String(u || '').toLowerCase();
  if (/usd|\$|불/.test(s)) return /백만/.test(s) ? { ccy: 'USD', f: 1e-3, lbl: '백만 달러' } : { ccy: 'USD', f: 1, lbl: '천 달러' };
  if (s.includes('억')) return { ccy: 'KRW', f: 1e-2, lbl: '억원' };
  if (s.includes('천')) return { ccy: 'KRW', f: 1e3, lbl: '천원' };
  if (s.includes('백만')) return { ccy: 'KRW', f: 1, lbl: '백만원' };
  return { ccy: 'KRW', f: 1e6, lbl: '원' };
}
const kbLbl = k => `${k % 10}Q${String(Math.floor(k / 10)).slice(2)}`;
const kbKey = l => (2000 + Number(l.slice(2))) * 10 + Number(l[0]);   // '4Q24' → 20244
const kbPrev = k => (k % 10 === 1 ? k - 7 : k - 1);
const kbChg = (cur, prev) => (cur == null || prev == null || prev === 0 ? null : cur / prev - 1);
function kbFmt(v) {
  if (v == null || !isFinite(v)) return '–';
  return Math.abs(v) >= 100 ? Math.round(v).toLocaleString('ko-KR') : v.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
}
const kbPct = r => (r == null ? '<span style="color:var(--text3)">–</span>'
  : `<span style="color:${r >= 0 ? 'var(--up)' : 'var(--down)'}">${r >= 0 ? '+' : '−'}${Math.abs(r * 100).toFixed(1)}%</span>`);

function pKrBacklog() {
  return `
  <div class="u5-head">
    <div class="u5-lede">원저자 「카페라떼 회원용 일정 및 수주잔고」(12-10 판)의 <b>주요 수주잔고 그림 26개</b>를 같은 순서로,
      우리가 DART 정기보고서 '매출 및 수주상황'에서 모은 <b>분기 말 수주잔고</b>로 다시 그렸습니다.
      단위는 원저자 표를 따르고, 아래 표는 원저자 '수주잔고' 시트 130곳에 12-10 판 그림에 새로 나온 3곳을 더했습니다 — 줄을 누르면 그림을 펼칩니다.</div>
    <div id="kb-asof" class="u5-asof"></div>
  </div>
  <div id="kb-grid" class="kb-grid"><div class="u5-msg">불러오는 중...</div></div>
  <div class="card kb-tcard">
    <div class="card-header"><span class="card-title">수주잔고 ${KB_LIST.length}곳</span>
      <span class="card-sub">원저자 '수주잔고' 시트 순서(맨 끝 3곳은 12-10 판 그림에 새로 나온 회사) · 전분기 · 전년동분기 = 최신 분기 대비</span></div>
    <div id="kb-table" class="kb-wrap"><div class="u5-msg">불러오는 중...</div></div>
  </div>`;
}

async function loadKrBacklog() {
  const grid = document.getElementById('kb-grid');
  if (!grid) return;
  try {
    const rows = await fetchAllPages(sb.from('dart_segment_revenue')
      .select('stock_code,bsns_year,quarter,segment_type,category,revenue')
      .in('segment_type', ['backlog_total', 'backlog_native', 'order_q', 'order_ytd', 'order_total', 'backlog_author', 'exact_won'])
      .in('stock_code', KB_LIST.map(x => x[0])).gte('bsns_year', 2020)
      .order('stock_code').order('bsns_year').order('quarter').order('segment_type').order('category'));
    if (!document.getElementById('kb-grid')) return;   // 그새 다른 페이지
    const val = {}, won = {}, auth = {}, wonA = {};
    const put = (o, c, k, v) => { (o[c] = o[c] || {})[k] = v; };
    let last = 0;
    (rows || []).forEach(r => {
      const m = KB_META[r.stock_code];
      const k = r.bsns_year * 10 + Number(String(r.quarter).slice(1));
      if (!m || r.revenue == null || !(k >= 20204)) return;
      const sw = KB_SEG_FROM[r.stock_code];
      const u = kbUnit(m[4]), seg = sw && k >= sw[0] ? sw[1] : (KB_SEG[r.stock_code] || 'backlog_total');
      if (r.segment_type === 'exact_won') {   // 원 단위 값 — 원저자 단위가 천원 · 원일 때만(태광 69,722,126천원)
        if (u.ccy === 'KRW' && u.f > 1 && r.category === seg) put(won, r.stock_code, k, r.revenue / (1e6 / u.f));
        if (u.ccy === 'KRW' && u.f > 1 && r.category === 'backlog_author') put(wonA, r.stock_code, k, r.revenue / (1e6 / u.f));
        return;
      }
      if (r.segment_type === 'backlog_author') {
        // 원저자 기준 값(백만원) — 이노스페이스는 원저자가 원화 표 백만원 숫자를 'USD 1000' 칸에 그대로 적어 변환 없이
        put(auth, r.stock_code, k, u.ccy === 'KRW' ? r.revenue * u.f : r.revenue);
        return;
      }
      const ok = u.ccy === 'USD' ? r.segment_type === 'backlog_native' && r.category === 'USD' : r.segment_type === seg;
      if (!ok) return;
      put(val, r.stock_code, k, r.revenue * u.f);
      if (k > last) last = k;
    });
    // 같은 칸(DART 백만원 값)이 있을 때만 덮는다 — 원 단위 값 → 원저자 기준 값 → 그 원 단위 값 순
    [won, auth, wonA].forEach(o => Object.entries(o).forEach(([c, ks]) => Object.entries(ks).forEach(([k, v]) => {
      if (val[c] && val[c][k] != null) val[c][k] = v;
    })));
    // 원저자 기준 4곳 — 기준 값이 없는 분기는 빈칸(DART 합계를 두면 기준이 섞여 전분기 칸이 가짜로 뛴다)
    Object.entries(KB_BASIS_FROM).forEach(([c, k0]) => Object.keys(val[c] || {}).forEach(k => {
      if (+k >= k0 && (auth[c] || {})[k] == null) delete val[c][k];
    }));
    // 원저자 단위 실수를 이어 적는 2곳 — 원저자 칸 첫 분기부터 DART 값 × 배수(원저자 값은 정수라 반올림)
    Object.entries(KB_SLIP).forEach(([c, f]) => {
      const k0 = Math.min(...Object.keys(KB_AUTHOR[c]).map(kbKey));
      Object.keys(val[c] || {}).forEach(k => { if (+k >= k0) val[c][k] = Math.round(val[c][k] * f); });
    });
    // 원저자 값 칸(KB_AUTHOR, 원저자 단위) — DART 값 위에 덮는다
    Object.entries(KB_AUTHOR).forEach(([c, cells]) => Object.entries(cells).forEach(([q, v]) => {
      (val[c] = val[c] || {})[kbKey(q)] = v;
    }));
    const keys = [];
    for (let k = 20204; last && k <= last; k = k % 10 === 4 ? k + 7 : k + 1) keys.push(k);
    KB.val = val; KB.keys = keys;
    kbRender();
  } catch (e) {
    const missing = /42P01|PGRST205|does not exist|Could not find/.test(`${e?.code} ${e?.message}`);
    if (!missing) console.warn('[주요 수주잔고]', e);
    const msg = `<div class="u5-msg">${missing ? '준비 중 — 데이터 테이블이 아직 없습니다.' : '불러오지 못했습니다 — ' + escapeHtml(e.message || '조회 실패')}</div>`;
    grid.innerHTML = msg;
    const tb = document.getElementById('kb-table');
    if (tb) tb.innerHTML = '';
  }
}

function unloadKrBacklog() {
  KB.charts.forEach(c => c.destroy());
  KB.charts = [];
  if (KB.big) { KB.big.destroy(); KB.big = null; }
  KB.open = null;
}

function kbRender() {
  const grid = document.getElementById('kb-grid'), tb = document.getElementById('kb-table');
  if (!grid || !tb || !KB.val) return;
  unloadKrBacklog();
  const keys = KB.keys, lk = keys[keys.length - 1];
  const asof = document.getElementById('kb-asof');
  if (!lk) {
    grid.innerHTML = '<div class="u5-msg">아직 모은 수주잔고가 없습니다 — 매일 20:20 정기보고서에서 채워집니다.</div>';
    tb.innerHTML = '';
    if (asof) asof.innerHTML = '';
    return;
  }
  if (asof) asof.innerHTML = `<b>${kbLbl(lk)} 기준</b> · 총 ${KB_GRAPHS.length}개 그래프 · 엑셀 배치 순서 · DART 정기보고서`;
  grid.innerHTML = KB_GRAPHS.map(c => kbCard(c)).join('');
  KB_GRAPHS.forEach(c => {
    const cv = document.getElementById(`kb-c-${c}`);
    if (cv && Object.keys(KB.val[c] || {}).length) KB.charts.push(kbChart(cv, c));
    else if (cv) cv.parentElement.innerHTML = '<div class="u5-msg">아직 모은 값이 없습니다</div>';
  });
  tb.innerHTML = kbTable();
}

function kbCard(code) {
  const m = KB_META[code], v = KB.val[code] || {}, lk = KB.keys[KB.keys.length - 1];
  return `<div class="card kb-card">
    <div class="kb-h"><b data-stock-open="${escAttr(code)}" data-stock-name="${escAttr(m[1])}" title="종목 상세">${escapeHtml(m[1])}</b>
      <small>${escapeHtml(kbUnit(m[4]).lbl)}</small>
      <span class="kb-v">${kbFmt(v[lk])} ${kbPct(kbChg(v[lk], v[kbPrev(lk)]))}</span></div>
    <div class="kb-c"><canvas id="kb-c-${escAttr(code)}" role="img" aria-label="${escAttr(m[1] + ' 분기 말 수주잔고')}"></canvas></div>
    ${KB_NOTE[code] ? `<div class="kb-f">${escapeHtml(KB_NOTE[code])}</div>` : ''}
  </div>`;
}

// 원저자 그림처럼 막대 하나(노란색) — 가로 4Q20 → 최신 분기, 세로 원저자 단위
function kbChart(cv, code) {
  const m = KB_META[code], u = kbUnit(m[4]), v = KB.val[code] || {}, t = chartTheme();
  return new Chart(cv, {
    type: 'bar',
    data: {
      labels: KB.keys.map(kbLbl),
      datasets: [{ label: m[1], data: KB.keys.map(k => v[k] ?? null), backgroundColor: SERIES_PAL[1], borderWidth: 0, borderRadius: 2, maxBarThickness: 22 }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: t.tooltipBg, titleColor: t.title, bodyColor: t.body, callbacks: { label: c => `${kbFmt(c.parsed.y)} ${u.lbl}` } },
      },
      scales: {
        x: { ticks: { color: t.tick, font: { size: 9 }, maxRotation: 0, autoSkip: true, autoSkipPadding: 6 }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: t.tick, font: { size: 9 }, maxTicksLimit: 5, callback: x => kbFmt(x) }, grid: { color: t.grid } },
      },
    },
  });
}

function kbTable() {
  const keys = KB.keys, lk = keys[keys.length - 1];
  const head = `<tr><th class="kb-nm">종목명</th><th class="kb-tx">업종</th><th class="kb-tx">주요생산제품</th><th class="kb-tx">단위</th>
    ${keys.map(k => `<th>${kbLbl(k)}</th>`).join('')}<th>전분기</th><th>전년동분기</th></tr>`;
  const body = KB_LIST.map(([code, name, sec, prod, unit]) => {
    const v = KB.val[code] || {};
    return `<tr class="kb-row" data-kb="${escAttr(code)}" onclick="kbToggleRow(event, '${escAttr(code)}')">
      <td class="kb-nm"><span class="kb-link" data-stock-open="${escAttr(code)}" data-stock-name="${escAttr(name)}" title="종목 상세">${escapeHtml(name)}</span>${KB_NOTE[code] ? ` <small title="${escAttr(KB_NOTE[code])}">※</small>` : ''}</td>
      <td class="kb-sec">${escapeHtml(sec)}</td><td class="kb-pd" title="${escAttr(prod)}">${escapeHtml(prod)}</td><td class="kb-sec">${escapeHtml(kbUnit(unit).lbl)}</td>
      ${keys.map(k => `<td class="u5-n${k === lk ? ' kb-last' : ''}">${kbFmt(v[k])}</td>`).join('')}
      <td class="u5-n">${kbPct(kbChg(v[lk], v[kbPrev(lk)]))}</td><td class="u5-n">${kbPct(kbChg(v[lk], v[lk - 10]))}</td></tr>`;
  }).join('');
  return `<table class="u5-tbl kb-tbl"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

// 표 줄 누르기 — 그 회사 그림을 줄 바로 아래에 펼친다(종목명은 종목 상세)
function kbToggleRow(ev, code) {
  if (ev?.target?.closest('[data-stock-open]')) return;
  const tb = document.getElementById('kb-table');
  if (!tb) return;
  if (KB.big) { KB.big.destroy(); KB.big = null; }
  tb.querySelector('.kb-bigrow')?.remove();
  tb.querySelectorAll('.kb-row.kb-open').forEach(el => el.classList.remove('kb-open'));
  if (KB.open === code) { KB.open = null; return; }
  KB.open = code;
  const tr = tb.querySelector(`.kb-row[data-kb="${CSS.escape(code)}"]`);
  if (!tr) return;
  tr.classList.add('kb-open');
  const m = KB_META[code];
  const w = Math.max(280, Math.min(760, tb.clientWidth - 24));
  tr.insertAdjacentHTML('afterend', `<tr class="kb-bigrow"><td colspan="${KB.keys.length + 6}">
    <div class="kb-bigbox" style="width:${w}px">
      <div class="kb-h"><b>${escapeHtml(m[1])}</b><small>${escapeHtml(kbUnit(m[4]).lbl)}${KB_NOTE[code] ? ' · ' + escapeHtml(KB_NOTE[code]) : ''}</small></div>
      <div class="kb-c kb-c-big"><canvas id="kb-big-c" role="img" aria-label="${escAttr(m[1] + ' 분기 말 수주잔고')}"></canvas></div>
    </div></td></tr>`);
  const cv = document.getElementById('kb-big-c');
  if (cv) KB.big = kbChart(cv, code);
}

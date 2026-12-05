/**
 * 10 天新手路線：一天只學一件事，ADX 自己一天。
 * 每一天有一頁（/route/:day）：先記住的一句話、幾段白話說明、要避免的誤會、接著去哪看，最後是小測驗。
 * 小測驗全部答對，那一天才算完成（進度存在這台裝置的瀏覽器裡）。
 * 總覽頂端的路線卡、「新手路線」頁、「第一次使用」那篇基礎觀念都用這一份。
 */
export interface QuizOption {
  key: string;
  text: string;
}

export interface QuizQuestion {
  q: string;
  options: QuizOption[];
  /** 正確選項的 key */
  answer: string;
  /** 交卷後顯示的說明（答對答錯都看得到） */
  explain: string;
}

export interface RouteDay {
  day: number;
  /** 路線圖上的短名稱（2～4 個字） */
  short: string;
  title: string;
  /** 英文或別名，標題下面的小字 */
  sub?: string;
  /** 一兩句話：今天要學什麼 */
  summary: string;
  /** 先記住這一句 */
  keyPoint: string;
  sections: { heading: string; text: string }[];
  /** 今天想避免的誤會 */
  avoid: string;
  links: { label: string; to: string }[];
  quiz: QuizQuestion[];
}

const o = (a: string, b: string, c: string): QuizOption[] => [
  { key: 'a', text: a },
  { key: 'b', text: b },
  { key: 'c', text: c },
];

export const ROUTE_DAYS: RouteDay[] = [
  {
    day: 1,
    short: 'K 線',
    title: 'K 線：一根 K 棒在說什麼',
    sub: 'Candlestick',
    summary: '一根 K 棒記下一段時間的開盤、最高、最低、收盤。今天學會看紅 K、綠 K 和上下影線。',
    keyPoint: 'K 棒的紅綠是和「當天的開盤價」比，不是和昨天的收盤比：跌了一整天的日子，也可能是一根紅 K。',
    sections: [
      { heading: '四個價格', text: '實體（粗的部分）是開盤到收盤；上影線頂端是最高價，下影線底端是最低價。台股紅 K 代表收盤比開盤高、綠 K 代表收盤比開盤低（美股的看盤軟體顏色可能相反，本站在設定裡可以切換）。' },
      { heading: '漲跌和紅綠是兩件事', text: '網站上寫的「漲 1.2%」是和前一天的收盤比。前一天收 100、今天開 95、收 97：今天跌了 3%，但收盤比開盤高，是一根紅 K。' },
      { heading: '比特幣的一天', text: '比特幣的網路全天運轉，沒有收盤。本站的日 K 是交易所用世界標準時間 0 點（台灣早上 8 點）切出來的時間段，所以台灣下午看到的「今天」那根還沒結束。' },
    ],
    avoid: '看到紅 K 就以為當天漲：紅綠只和當天開盤比。',
    links: [
      { label: '基礎觀念：K 線怎麼看', to: '/basics/candles' },
      { label: '總覽的三檔價格', to: '/' },
      { label: '0050 圖表', to: '/chart/0050' },
    ],
    quiz: [
      {
        q: '前一天收盤 100，今天開盤 95、收盤 97。今天的 K 棒和漲跌是？',
        options: o('綠 K，跌 3%', '紅 K，跌 3%', '紅 K，漲 2%'),
        answer: 'b',
        explain: '紅綠和當天開盤比（97 比 95 高，紅 K）；漲跌和前一天收盤比（97 比 100 低，跌 3%）。',
      },
      {
        q: '一根 K 棒的上影線頂端代表什麼？',
        options: o('這段時間的最高價', '這段時間的收盤價', '這段時間的平均價'),
        answer: 'a',
        explain: '上影線頂端是最高價、下影線底端是最低價；實體的兩端才是開盤和收盤。',
      },
      {
        q: '台灣時間下午 3 點看比特幣的日 K，最右邊那一根是？',
        options: o('昨天已經結束的日 K', '從今天早上 8 點開始、還沒結束的日 K', '上週的週 K'),
        answer: 'b',
        explain: '比特幣的網路沒有收盤；本站的日 K 是交易所依台灣早上 8 點切出來的時間段，下午看到的最後一根還在變動，要到隔天早上 8 點才結束。',
      },
    ],
  },
  {
    day: 2,
    short: '趨勢',
    title: '趨勢、盤整與支撐壓力',
    summary: '價格不是只有漲跌，還有「有方向」和「沒方向」。今天學會分辨趨勢和盤整，以及支撐、壓力是什麼。',
    keyPoint: '先分清楚現在是「趨勢」還是「盤整」，再決定要看哪一類指標；同一個指標在兩種盤勢裡的表現可能差很多。',
    sections: [
      { heading: '趨勢和盤整', text: '上升趨勢是高點、低點都越墊越高；下跌趨勢是越來越低；盤整是在一個區間裡來回，沒有明確方向。' },
      { heading: '支撐和壓力', text: '支撐是過去價格跌到附近就止跌的地方，壓力是漲到附近就漲不上去的地方。它們是「過去的參考價位」，不是保證會守住的牆。' },
      { heading: '跌破要看收盤', text: '盤中跌破、收盤又站回來的情況，很多人不算跌破。本站判斷跌破、站上都用收盤價。' },
    ],
    avoid: '把支撐當成「一定會守住」的價位：支撐也可能被跌破，跌破之後還可能變成壓力。',
    links: [
      { label: '基礎觀念：趨勢、盤整與支撐壓力', to: '/basics/trend' },
      { label: '0050 圖表', to: '/chart/0050' },
    ],
    quiz: [
      {
        q: '價格的高點和低點都一次比一次低，這是？',
        options: o('上升趨勢', '盤整', '下跌趨勢'),
        answer: 'c',
        explain: '高點、低點都越來越低是下跌趨勢；越墊越高是上升趨勢；在區間裡來回是盤整。',
      },
      {
        q: '價格盤中跌破支撐，收盤又回到支撐之上。照本站的說法這算什麼？',
        options: o('還不算跌破，本站判斷跌破看收盤價', '已經確定跌破，支撐失效', '支撐變得更可靠了'),
        answer: 'a',
        explain: '本站判斷跌破、站上都用收盤價。盤中跌破、收盤站回，很多人不把它算成跌破。',
      },
      {
        q: '關於支撐，哪一句比較正確？',
        options: o('支撐是保證會守住的價位', '支撐是過去止跌的參考價位，也可能被跌破', '支撐和價格沒有關係'),
        answer: 'b',
        explain: '支撐、壓力都是用過去的價格找出來的參考，不是保證。',
      },
    ],
  },
  {
    day: 3,
    short: '均線',
    title: '均線與黃金／死亡交叉',
    sub: 'Moving Average',
    summary: '把最近 N 天的收盤價平均起來，看出價格的大方向。今天也會釐清：為什麼卡片還寫「黃金交叉、偏多」時，價格可能早就在均線下面。',
    keyPoint: '均線是「過去 N 天的平均」，一定比價格慢；黃金交叉說的是兩條均線的相對位置，不是今天的價格在哪裡。',
    sections: [
      { heading: '均線怎麼看', text: '價格在均線上面，代表現在比過去 N 天的平均貴；在下面代表比平均便宜。天數越短越貼近價格、轉向越快；天數越長越平滑、越慢。' },
      { heading: '黃金交叉、死亡交叉', text: '短天期均線往上穿過長天期均線叫黃金交叉，往下穿過叫死亡交叉。0050 看 20 日和 60 日，VOO、比特幣看 50 日和 200 日。' },
      { heading: '交叉和價格可能說不一樣', text: '價格急跌時，會先跌破兩條均線，均線要過一陣子才交叉。本站在價格已經跌破（或站上）兩條均線、但還沒交叉時，把黃金交叉標「中性」，並提醒可能快要交叉。' },
    ],
    avoid: '以為「黃金交叉」就是「現在價格強」：交叉是兩條均線的位置，價格可能已經在兩條線下面了。',
    links: [
      { label: '指標百科：移動平均線', to: '/learn/sma?asset=0050' },
      { label: '指標百科：均線交叉', to: '/learn/ma-cross?asset=0050' },
      { label: '在圖表上加均線', to: '/chart/0050' },
    ],
    quiz: [
      {
        q: '20 日均線是什麼？',
        options: o('最近 20 天收盤價的平均', '20 天後的預測價格', '最近 20 天的最高價'),
        answer: 'a',
        explain: '移動平均線就是最近 N 天收盤價的平均，每天往前移一天重算。',
      },
      {
        q: '0050 的 20 日均線剛往上穿過 60 日均線，這叫？',
        options: o('死亡交叉', '黃金交叉', '跳空缺口'),
        answer: 'b',
        explain: '短天期均線往上穿過長天期均線是黃金交叉；往下穿過是死亡交叉。',
      },
      {
        q: '價格已經跌到兩條均線下面，但兩條均線還沒交叉。本站的黃金交叉卡片會怎麼標？',
        options: o('一定標偏多', '一定標過冷', '標中性，並提醒可能快要交叉'),
        answer: 'c',
        explain: '均線比價格慢。價格已經在兩條線下面時，繼續標「偏多」和實際狀況不符，所以本站改標中性。',
      },
    ],
  },
  {
    day: 4,
    short: '成交量',
    title: '成交量：價格有沒有人跟',
    sub: 'Volume',
    summary: '成交量是這段時間買賣了多少。今天學會用「今天是均量的幾倍」看量大量小，以及爆量之後要和誰比。',
    keyPoint: '量本身沒有方向，要和價格一起看；爆量之後的「量縮」要和爆量「之前」的均量比，不是和被拉高的均量比。',
    sections: [
      { heading: '幾倍算量大', text: '本站和最近 20 天的均量比：2 倍以上算爆量，1.3 倍以上算量增，0.6 倍以下算量縮，中間算持平。這是本站為了說明訂的門檻，各家看盤軟體不一定一樣。' },
      { heading: '價和量一起看', text: '上漲時量放大，代表買的人積極；下跌時量放大，可能是賣壓重，也可能是恐慌賣完。只看量不能判斷方向。' },
      { heading: '爆量之後', text: '爆量那幾天會把 20 日均量拉高，之後就算量回到平常，和均量比也會像「量縮」。所以本站會另外寫出「和放量之前比是幾倍」，連續 2 天在 1.3 倍以內才算回到平常。' },
      { heading: 'ETF 的量', text: '0050、VOO 有造市商隨時報價，成交量不完全代表投資人的買賣意願，量的訊號只能參考。' },
    ],
    avoid: '以為爆量就是要漲（或要跌）：量沒有方向，要看價格往哪走。',
    links: [
      { label: '指標百科：成交量', to: '/learn/volume?asset=0050' },
      { label: '總覽的指標狀態', to: '/' },
    ],
    quiz: [
      {
        q: '今天的成交量是 20 日均量的 2.4 倍。照本站的分法這是？',
        options: o('量縮', '持平', '爆量'),
        answer: 'c',
        explain: '本站把 2 倍以上算爆量、1.3 倍以上算量增、0.6 倍以下算量縮。',
      },
      {
        q: '下跌時成交量放大，下面哪一句比較正確？',
        options: o('一定會繼續跌', '可能是賣壓重，也可能是恐慌賣完，要再看之後幾天', '代表明天一定反彈'),
        answer: 'b',
        explain: '價跌量增有兩種解讀，要看之後量有沒有縮回來、價格有沒有再創新低。',
      },
      {
        q: '爆量幾天後，今天的量是 20 日均量的 0.5 倍。為什麼不能直接說「量縮、沒人買」？',
        options: o('因為 20 日均量包含爆量那幾天、被拉高了，要和爆量之前的均量比', '因為成交量資料是錯的', '因為量縮一定代表要漲'),
        answer: 'a',
        explain: '被爆量拉高的均量會讓平常的量看起來像量縮，要和放量之前的均量比，才看得出量是不是回到平常。',
      },
    ],
  },
  {
    day: 5,
    short: 'ADX',
    title: 'ADX：先判斷是趨勢還是盤整',
    sub: 'DMI／ADX 趨向指標',
    summary: '指標意見不一致時，先看 ADX 判斷現在是趨勢盤還是盤整，再決定以哪一類指標為主。這一天只學 ADX。',
    keyPoint: 'ADX 只看「趨勢強不強」，不看漲跌：ADX 很高可能是強勢上漲，也可能是強勢下跌，方向要看 +DI、−DI。',
    sections: [
      { heading: '數字怎麼看', text: 'ADX 25 以上代表趨勢明確，這時以均線、MACD 這類趨勢指標為主；20 以下代表盤整，這時 RSI、KD、布林通道這類擺盪指標比較有參考價值；20～25 之間兩類都要打折看。這是教科書的分法，不是保證。' },
      { heading: '方向看 DI', text: '+DI 在 −DI 之上代表上漲的力量比較強，反過來代表下跌的力量比較強。ADX 本身只告訴你這股力量強不強。' },
      { heading: 'ADX 比較慢', text: 'ADX 是好幾層平均算出來的，單日的大漲大跌不會馬上讓它升高；趨勢剛開始時，它可能還在 20 以下。' },
      { heading: '總覽的「綜合判斷」', text: '總覽每一檔指標清單上方的綜合判斷，就是先看 ADX，再數趨勢指標和擺盪指標的標籤寫出來的。' },
    ],
    avoid: '把 ADX 很高當成「要漲了」：ADX 不分漲跌，下跌趨勢很強時 ADX 也會很高。',
    links: [
      { label: '指標百科：DMI／ADX', to: '/learn/dmi?asset=0050' },
      { label: '總覽的綜合判斷', to: '/' },
      { label: '基礎觀念：趨勢、盤整與支撐壓力', to: '/basics/trend' },
    ],
    quiz: [
      {
        q: 'ADX 是 34，而且 −DI 在 +DI 之上。比較合理的理解是？',
        options: o('趨勢明確，而且是下跌的力量比較強', '盤整，沒有方向', 'ADX 很高，所以要漲了'),
        answer: 'a',
        explain: 'ADX 25 以上代表趨勢明確；方向看 DI，−DI 在上面代表下跌的力量比較強。',
      },
      {
        q: 'ADX 是 16，照教科書的分法，這時以哪一類指標為主？',
        options: o('均線、MACD 這類趨勢指標', 'RSI、KD、布林通道這類擺盪指標', '兩類都不用看'),
        answer: 'b',
        explain: 'ADX 20 以下代表盤整，一般的說法是這時擺盪指標比較有參考價值，趨勢指標要打折看。',
      },
      {
        q: '今天大漲 5%，ADX 卻幾乎沒變。為什麼？',
        options: o('網站算錯了', 'ADX 是好幾層平均算出來的，反應比較慢', 'ADX 只在下跌時才會動'),
        answer: 'b',
        explain: 'ADX 經過好幾次平滑，單日的大漲大跌不會馬上反映出來。',
      },
    ],
  },
  {
    day: 6,
    short: 'RSI',
    title: 'RSI：漲的力道和跌的力道',
    sub: 'Relative Strength Index',
    summary: '比較最近一段時間「漲的力道」和「跌的力道」，用 0～100 表示。今天學會過熱、過冷是什麼意思，以及它不是什麼意思。',
    keyPoint: '過冷（超賣）只是在說「最近跌的力道比較強」，不是在說「現在便宜、該買了」。在明確跌勢裡，RSI 可能長時間停在低檔。',
    sections: [
      { heading: '怎麼看數字', text: '常見門檻是 70 以上叫過熱（超買）、30 以下叫過冷（超賣）。0050 用 RSI(6)，門檻改成 80／20。本站回測的買進規則是「從超賣區由下往上穿回門檻」，不是一進超賣區就買。' },
      { heading: '為什麼兩頁的 RSI 不一樣', text: '總覽的 0050 用 6 天，VOO 和比特幣用 14 天；有的頁面用還原權息的價格。數字不同時，先看那一頁寫的天數和價格，再比數字。' },
      { heading: '要先看大方向', text: '第 5 天學過：ADX 20 以下偏盤整，這時 RSI 比較有參考價值；ADX 很高、趨勢向下時，過冷可能只是跌勢還沒結束，不能當成反彈訊號。' },
    ],
    avoid: '看到總覽標「過冷」就理解成「該買」；同一檔在不同頁看到兩個 RSI，就以為網站算錯。',
    links: [
      { label: '指標百科：RSI', to: '/learn/rsi?asset=0050' },
      { label: '在 0050 圖表上看 RSI', to: '/chart/0050' },
      { label: '基礎觀念：領先與落後指標', to: '/basics/leading-lagging' },
    ],
    quiz: [
      {
        q: '0050 的 RSI(6) 掉到 15，總覽標成「過冷」。這代表什麼？',
        options: o('已經跌過頭，明天很可能反彈，可以買', '最近跌的力道比漲的力道強，但不代表現在就該買', '網站建議立刻買進'),
        answer: 'b',
        explain: '過冷只是在描述最近的力道，不是買賣建議，也不代表馬上會反彈。',
      },
      {
        q: '同一天，總覽的 RSI 是 14，另一頁是 27。最可能的原因是？',
        options: o('網站算錯了，兩個數字應該一樣', '兩頁用的天數，或價格有沒有還原權息，可能不一樣', '要取兩個數字的平均才是真正的 RSI'),
        answer: 'b',
        explain: '天數不同（6 天和 14 天）、用不用還原權息價格，都會讓 RSI 不一樣。先看那一頁寫的參數。',
      },
      {
        q: '總覽顯示 ADX 34（趨勢向下），同時 RSI 過冷。比較合理的理解是？',
        options: o('過冷出現就該抄底', '在明確跌勢裡，RSI 可能一直停在低檔，過冷不等於反彈訊號', '以 RSI 為主，ADX 可以先忽略'),
        answer: 'b',
        explain: '趨勢明確時以趨勢指標為主，擺盪指標的過冷、過熱要打折看。',
      },
    ],
  },
  {
    day: 7,
    short: 'KD',
    title: 'KD：短線的快線和慢線',
    sub: 'Stochastic Oscillator',
    summary: 'KD 看今天的收盤落在最近 9 天高低區間的哪個位置。今天學會 K、D 兩條線，以及「高檔」「低檔」交叉。',
    keyPoint: 'KD 比 RSI 更敏感：K 在 D 之上本站就標偏多，所以它可能比別的指標早翻，也可能翻來翻去。',
    sections: [
      { heading: '兩條線', text: 'K 是比較快的線，D 是 K 的平均、比較慢。K 往上穿過 D 叫黃金交叉，往下穿過叫死亡交叉。本站的參數是 9 天，K 高於 80 算高檔、低於 20 算低檔。' },
      { heading: '標籤怎麼來', text: 'K 在 80 以上標「過熱」、20 以下標「過冷」；中間只要 K 在 D 之上就標偏多、之下就標偏空。標準和 MACD 不一樣，所以同樣是短線轉強，KD 可能已經標偏多、MACD 還是中性。' },
      { heading: '本站的回測規則', text: '只在 D 低於 20 時的黃金交叉買進（低檔黃金交叉），不是每次交叉都買。' },
    ],
    avoid: '以為 KD 交叉一次就代表方向改變：KD 很敏感，盤整時可能來回交叉好幾次。',
    links: [
      { label: '指標百科：KD', to: '/learn/kd?asset=0050' },
      { label: '在 0050 圖表上看 KD', to: '/chart/0050' },
    ],
    quiz: [
      {
        q: 'K 值是 85，照本站的標法，KD 的卡片會標？',
        options: o('過熱', '過冷', '中性'),
        answer: 'a',
        explain: '本站 KD 的高檔門檻是 80，K 在 80 以上標過熱（短線漲多），不是賣出建議。',
      },
      {
        q: 'KD 已經標偏多，MACD 卻還是中性。最可能的原因是？',
        options: o('其中一個算錯了', '兩個指標標「偏多」的標準不同，KD 比較敏感', 'MACD 只看成交量'),
        answer: 'b',
        explain: 'KD 只要 K 在 D 之上就標偏多；MACD 要 DIF 在訊號線之上、也在 0 軸之上才標偏多。',
      },
      {
        q: '本站 KD 的回測，買進規則是？',
        options: o('每次 K 往上穿過 D 都買', 'D 低於 20 時，K 往上穿過 D 才買', 'K 高於 80 就買'),
        answer: 'b',
        explain: '本站用的是低檔黃金交叉：D 低於 20 時的黃金交叉，隔天開盤買進。',
      },
    ],
  },
  {
    day: 8,
    short: 'MACD',
    title: 'MACD：DIF、訊號線和柱狀體',
    sub: 'Moving Average Convergence Divergence',
    summary: 'MACD 用兩條指數均線的差距看趨勢的方向和力道。今天學會 DIF、訊號線、柱狀體和 0 軸各在說什麼。',
    keyPoint: '柱狀體變短只是 DIF 和訊號線的差距變小，不等於已經轉跌；DIF 在 0 軸之上或之下，才是短期和長期均線誰高的問題。',
    sections: [
      { heading: '三個東西', text: 'DIF 是 12 日和 26 日指數均線的差距；訊號線是 DIF 的 9 日平均；柱狀體是 DIF 減訊號線。0 軸代表短期和長期均線一樣高。' },
      { heading: '本站的標籤', text: 'DIF 在訊號線之上、也在 0 軸之上標偏多；在訊號線之上但還在 0 軸之下標中性（跌勢可能趨緩，還沒轉成多頭）；反過來同理。' },
      { heading: '柱狀體變長、變短', text: '柱狀體在 0 軸之上越來越長，代表往上的力道在增強；越來越短代表往上的力道在減弱，但 DIF 可能還在上面。卡片會寫出已經連續幾天變長或變短。' },
    ],
    avoid: '把「柱狀體縮短」直接讀成「要跌了」：它是力道的變化，不是方向已經改變。',
    links: [
      { label: '指標百科：MACD', to: '/learn/macd?asset=0050' },
      { label: '在 0050 圖表上看 MACD', to: '/chart/0050' },
    ],
    quiz: [
      {
        q: 'DIF 在訊號線之上，但還在 0 軸之下。本站的 MACD 卡片會標？',
        options: o('偏多', '中性', '偏空'),
        answer: 'b',
        explain: 'DIF 在訊號線之上但還在 0 軸之下：跌勢可能趨緩，但還沒轉成多頭，本站標中性。',
      },
      {
        q: '柱狀體在 0 軸之上，已經連續 3 天變短。比較正確的理解是？',
        options: o('已經轉成下跌趨勢', '往上的力道在減弱，但 DIF 還在訊號線之上', '柱狀體和價格無關'),
        answer: 'b',
        explain: '柱狀體是 DIF 和訊號線的差距。變短代表差距縮小（力道減弱），還沒有交叉就不算方向改變。',
      },
      {
        q: 'MACD 的 0 軸代表什麼？',
        options: o('價格等於 0', '短期和長期的指數均線一樣高', '成交量等於平均'),
        answer: 'b',
        explain: 'DIF 是兩條均線的差距，差距是 0 就是兩條一樣高；DIF 在 0 軸之上代表短期均線比長期高。',
      },
    ],
  },
  {
    day: 9,
    short: '布林',
    title: '布林通道：價格離平均多遠',
    sub: 'Bollinger Bands',
    summary: '布林通道用 20 日均線加減 2 倍標準差畫出上下軌。今天學會通道的寬窄和價格碰到上下軌是什麼意思。',
    keyPoint: '碰到上軌不等於要跌、碰到下軌不等於要漲：在強勢趨勢裡，價格可能沿著上軌（或下軌）走一段。',
    sections: [
      { heading: '三條線', text: '中軌是 20 日均線；上軌、下軌是中軌加減 2 倍標準差。價格波動大時通道變寬，波動小時變窄。' },
      { heading: '本站的標籤', text: '收盤在上軌之上標過熱、在下軌之下標過冷；在通道裡面時，靠近上半部標偏多、下半部標偏空。' },
      { heading: '和 ADX 一起看', text: '布林通道的「碰到下軌、偏離平均很多」比較適合盤整（ADX 20 以下）；趨勢明確時，價格可能一直貼著下軌往下走。' },
    ],
    avoid: '把下軌當成「一定會彈回來」的地板：跌勢裡價格可能沿著下軌一路走低。',
    links: [
      { label: '指標百科：布林通道', to: '/learn/bollinger?asset=0050' },
      { label: '在 0050 圖表上看布林通道', to: '/chart/0050' },
    ],
    quiz: [
      {
        q: '布林通道的中軌是什麼？',
        options: o('20 日均線', '最近 20 天的最高價', '昨天的收盤價'),
        answer: 'a',
        explain: '中軌是 20 日均線，上下軌是中軌加減 2 倍標準差。',
      },
      {
        q: '布林通道突然變很寬，代表什麼？',
        options: o('最近的波動變大了', '一定要漲了', '成交量變小了'),
        answer: 'a',
        explain: '通道寬度跟著標準差變，波動大通道就寬，和方向無關。',
      },
      {
        q: 'ADX 30、趨勢向下，價格收在下軌之下。比較合理的理解是？',
        options: o('一定會彈回通道裡，可以放心買', '偏離平均很多，但趨勢明確時價格可能沿著下軌繼續走', '布林通道算錯了'),
        answer: 'b',
        explain: '趨勢明確時以趨勢指標為主，布林通道的過冷要打折看。',
      },
    ],
  },
  {
    day: 10,
    short: '回測',
    title: '回測：訊號和賺錢是兩回事',
    sub: 'Backtest',
    summary: '把指標的買賣規則套在過去的價格上，和「買了一直抱著」比。今天學會看懂回測的數字，也知道它的限制。',
    keyPoint: '勝率高不代表賺得多；回測是過去的成績，換一段期間，冠軍可能就不靈了。',
    sections: [
      { heading: '先跟一直抱著比', text: '回測結果要和同一段期間「買了一直抱著」比。策略排行榜最上面那一句會寫：這段期間有幾個策略真的贏過一直抱著。' },
      { heading: '勝率和報酬', text: '勝率只看賺錢的交易占幾成，不管每次賺賠多少。想比誰賺得多，看總報酬或年化報酬；期間不同時，用年化報酬比較公平。' },
      { heading: '期間會改變結論', text: '只看近 1 年的冠軍，可能只是剛好遇到適合它的行情。排行榜會把短期冠軍放到近 10 年再算一次。' },
      { heading: '定期定額也可以回測', text: '動態定投頁可以把「跌多買多、漲多買少」的價格階梯拿去回測，和一般定投比，也可以輸入自己每一筆，和一次買進、平均分批比平均成本。' },
    ],
    avoid: '看到勝率 80% 就以為很會賺：勝率高、每次只賺一點的策略，總報酬可能輸給一直抱著。',
    links: [
      { label: '回測：黃金交叉', to: '/backtest?asset=0050&strategy=ma-cross' },
      { label: '策略排行榜', to: '/backtest/rank?asset=0050' },
      { label: '動態定投', to: '/backtest/dca?asset=0050' },
      { label: '基礎觀念：回測要注意什麼', to: '/basics/backtest' },
    ],
    quiz: [
      {
        q: '策略 A 勝率 80%，策略 B 勝率 40%。哪一個比較賺錢？',
        options: o('一定是 A', '一定是 B', '只看勝率不知道，要看總報酬或年化報酬'),
        answer: 'c',
        explain: '勝率不管每次賺賠多少。B 可能每次賺很多、賠很少，總報酬反而比較高。',
      },
      {
        q: '回測結果應該先跟什麼比？',
        options: o('同一段期間「買了一直抱著」', '別人的回測截圖', '銀行定存利率就好'),
        answer: 'a',
        explain: '如果一直抱著就賺得比較多，交易規則就沒有幫上忙。',
      },
      {
        q: '某個策略近 1 年是排行榜冠軍。比較謹慎的做法是？',
        options: o('直接照它買賣', '放到更長的期間（例如近 10 年）看它的成績還好不好', '冠軍不會變，不用再看'),
        answer: 'b',
        explain: '短期間的冠軍可能只是剛好遇到適合它的行情，換一段期間成績可能差很多。',
      },
    ],
  },
];

/* ───────── 進度（存在這台裝置的瀏覽器裡） ───────── */

/** 舊版 7 天路線的進度（打勾就算完成）；內容和規則都換了，讀到時直接清掉，不搬過來 */
export const OLD_ROUTE_STORAGE_KEY = 'beginner-route-v1';
export const ROUTE_STORAGE_KEY = 'beginner-route-v2';

export interface RouteProgress {
  /** 小測驗全部答對的是第幾天 */
  done: number[];
  /** 總覽不顯示路線卡 */
  hidden: boolean;
}

export const EMPTY_PROGRESS: RouteProgress = { done: [], hidden: false };

export function parseRouteProgress(raw: string | null): RouteProgress {
  if (!raw) return { ...EMPTY_PROGRESS };
  try {
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...EMPTY_PROGRESS };
    const done = Array.isArray(v.done)
      ? [...new Set(v.done.filter((x: unknown): x is number => Number.isInteger(x) && (x as number) >= 1 && (x as number) <= ROUTE_DAYS.length))].sort(
          (a, b) => (a as number) - (b as number),
        )
      : [];
    return { done: done as number[], hidden: v.hidden === true };
  } catch {
    return { ...EMPTY_PROGRESS };
  }
}

/** 下一個還沒完成的是第幾天；全部完成時是 null */
export function nextRouteDay(done: readonly number[]): number | null {
  return ROUTE_DAYS.find((d) => !done.includes(d.day))?.day ?? null;
}

export function getRouteDay(day: number): RouteDay | undefined {
  return ROUTE_DAYS.find((d) => d.day === day);
}

/** 交卷：每一題都選了、而且都選對，才算這一天完成 */
export function gradeQuiz(day: RouteDay, picks: Record<number, string | undefined>): { correct: number; total: number; passed: boolean; unanswered: number } {
  const total = day.quiz.length;
  let correct = 0;
  let unanswered = 0;
  day.quiz.forEach((q, i) => {
    const p = picks[i];
    if (p == null) unanswered++;
    else if (p === q.answer) correct++;
  });
  return { correct, total, passed: correct === total, unanswered };
}

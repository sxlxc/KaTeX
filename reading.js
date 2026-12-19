/* exported readingSamples */
// Keep the surrounding punctuation in the language of each passage.
const readingSamples = [
    {
        id: "gaussian-integral",
        title: "The Gaussian integral",
        lang: "en",
        source: String.raw`Let $I=\int_{-\infty}^{\infty}e^{-x^2}\,dx$. Squaring $I$ gives us a second coordinate, and with it a circle. At every point on the circle of radius $r$, the integrand $e^{-(x^2+y^2)}$ has the same value. A thin ring of width $dr$ contributes in proportion to its circumference, $2\pi r$.

$$
I^2=\int_0^\infty 2\pi r\,e^{-r^2}\,dr=\pi
$$

Since the area under the original curve is positive, we take the positive root, $I=\sqrt{\pi}$.`,
    },
    {
        id: "random-cut",
        title: "A cut made by coin tosses",
        lang: "zh-Hans",
        source: String.raw`给定一张无向简单图 $G=(V,E)$，怎样把顶点分成两组，让尽量多的边横跨两组？不妨给每个顶点独立地抛一次公平硬币，把正面朝上的顶点放进集合 $S$。记横跨两组的边集为 $\delta(S)$。每条边的两个端点恰好分居两侧的概率都是 $\tfrac12$，因此

$$
\mathbb{E}\bigl[|\delta(S)|\bigr]=\sum_{e\in E}\Pr[e\in\delta(S)]=\frac{|E|}{2}.
$$

既然平均能切到一半的边，就一定有一种分法，至少能切到 $\lceil |E|/2\rceil$ 条边。`,
    },
    {
        id: "two-beacons",
        title: "When two beacons flash",
        lang: "en",
        source: String.raw`From the pier, we watch a white beacon flash every $7$ seconds and a red one every $9$. Their first flashes come $2$ and $4$ seconds after we start the stopwatch. When will we see both lights together?

The time $t$, in seconds, must satisfy $t\equiv 2\pmod 7$ and $t\equiv 4\pmod 9$. The first coincidence comes at $t=58$. Since $\gcd(7,9)=1$, the pattern repeats every $63$ seconds.`,
    },
    {
        id: "grid-diagonal",
        title: "Across the tiled floor",
        lang: "zh-Hant",
        source: String.raw`在一塊鋪了 $12\times 8$ 塊正方形地磚的長方形地板上，從一角拉一條直線到對角。這條線穿過幾塊地磚的內部？

每跨過一條磚縫，就會進入下一塊地磚。可是，當直線恰好經過格點時，橫、直兩條磚縫只能算一次。由於 $\gcd(12,8)=4$，線段內部有 $3$ 個這樣的格點，所以答案是 $1+11+7-3=16$ 塊。`,
    },
    {
        id: "perfect-fifth",
        title: "Tuning a fifth",
        lang: "en",
        source: String.raw`A violinist tunes the A string to $440\,\mathrm{Hz}$. A pure fifth above it puts the open E string at $\tfrac32\cdot440=660\,\mathrm{Hz}$. On a piano tuned in equal temperament, the same seven semitones multiply the frequency by $2^{7/12}$, giving about $659.26\,\mathrm{Hz}$. Sound the two E notes together and listen for a slow beat, roughly once every $1.35$ seconds.`,
    },
    {
        id: "least-squares",
        title: "The line of best fit",
        lang: "zh-Hans",
        source: String.raw`把一组观测点 $(x_i,y_i)$ 画在纸上，试着用直线 $y=ax+b$ 描述它们的趋势。若以竖直方向的残差平方和为准，最佳直线一定经过点 $(\bar x,\bar y)$。只要横坐标不全相同，斜率和截距就唯一确定了。

$$
\hat a=\frac{\sum_{i=1}^n(x_i-\bar x)(y_i-\bar y)}{\sum_{i=1}^n(x_i-\bar x)^2},\qquad
\hat b=\bar y-\hat a\bar x
$$

现在把每个点都向上平移 $3$ 个单位。分子里的 $y_i-\bar y$ 保持不变，因而斜率不变，截距则增加了 $3$。`,
    },
    {
        id: "koch-snowflake",
        title: "The edge of a snowflake",
        lang: "ja",
        source: String.raw`一辺の長さが $1$ の正三角形から出発する。各辺を三等分し、中央の線分を底辺として外側に正三角形を描き、その底辺を消す。この操作を $n$ 回繰り返すと、輪郭をなす線分の本数は $3\cdot 4^n$ 本になり、一本の長さは $3^{-n}$ になる。

$$
L_n=3\cdot 4^n\cdot 3^{-n}=3\left(\frac43\right)^n
$$

コッホ雪片の周の長さ $L_n$ は限りなく大きくなる。ところが、雪片が囲む面積は有限の値に近づいていく。`,
    },
    {
        id: "birthday-pairs",
        title: "A shared birthday",
        lang: "en",
        source: String.raw`A class of $23$ students contains $\binom{23}{2}=253$ pairs. How likely is it that at least one pair shares a birthday? Assume independent birthdays, each equally likely to fall on any of $365$ days.

Count the ways a match can be avoided. The first student can claim any date. Each new arrival must pick one of the dates still free. For a class of $n\leq365$ students, the chance of a match is

$$
p_n=1-\prod_{k=0}^{n-1}\left(1-\frac{k}{365}\right),\qquad p_{23}\approx 0.5073.
$$`,
    },
    {
        id: "cycling-speeds",
        title: "A ride out and back",
        lang: "ko",
        source: String.raw`강변 자전거길을 따라 $12\,\mathrm{km}$를 달린 뒤 같은 길로 돌아왔다. 갈 때는 시속 $18\,\mathrm{km}$, 올 때는 시속 $12\,\mathrm{km}$로 달렸다면 왕복 평균 속력은 얼마일까?

두 속력의 산술평균은 시속 $15\,\mathrm{km}$다. 하지만 갈 때는 $40$분, 올 때는 $60$분이 걸렸다. 느리게 달린 시간이 더 길다. 전체 거리 $24\,\mathrm{km}$를 걸린 시간 $\tfrac53$시간으로 나누면 평균 속력은 시속 $14.4\,\mathrm{km}$가 된다.`,
    },
    {
        id: "hall-matching",
        title: "A scheduling obstruction",
        lang: "zh-Hans",
        source: String.raw`周一到周四每天有一个实验时段，四位同学各需预约一天。小林、小周和小陈都只能选周一或周二，小吴则哪天都可以。虽然每个人都有选择，而且每个时段都有人愿意来，预约表却怎么也排不满。

把前三位同学组成的集合记为 $S$，他们能选的时段合起来记为 $N(S)$。这里 $|N(S)|=2<3=|S|$，违反了霍尔定理中的条件。如果小陈也能选周三，四个人就都能排上了。`,
    },
];

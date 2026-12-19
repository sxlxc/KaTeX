/* exported displaySamples */
// Shared by the single-font and comparison views. Keep every display editable.
const displaySamples = [
    {
        id: "euler-product",
        title: "Euler’s product",
        lang: "en",
        source: String.raw`Every positive integer has a unique prime factorization, so the sum over integers can also be written as a product over primes.

$$
\zeta(2)
= \sum_{n=1}^{\infty} \frac{1}{n^2}
= \prod_{p\,\mathrm{prime}} \left(1-\frac{1}{p^2}\right)^{\!-1}
= \frac{\pi^2}{6}
$$`,
    },
    {
        id: "half-angles",
        title: "Half angles",
        lang: "en",
        source: String.raw`Repeatedly halving an angle leads to nested square roots.

$$
\begin{aligned}
2\cos\frac{\pi}{32}
  &= \sqrt{2+\sqrt{2+\sqrt{2+\sqrt{2}}}} \\[1em]
\tan\frac{\pi}{8}
  &= \sqrt{2}-1
   = \cfrac{1}{2+\cfrac{1}{2+\cfrac{1}{2+\ddots}}}
\end{aligned}
$$`,
    },
    {
        id: "vandermonde",
        title: "Vandermonde determinant",
        lang: "en",
        source: String.raw`If any two of the four points coincide, two rows become identical and the determinant vanishes.

$$
\begin{vmatrix}
1 & x_1 & x_1^2 & x_1^3 \\
1 & x_2 & x_2^2 & x_2^3 \\
1 & x_3 & x_3^2 & x_3^3 \\
1 & x_4 & x_4^2 & x_4^3
\end{vmatrix}
= \prod_{1\le i<j\le 4} (x_j-x_i)
$$`,
    },
    {
        id: "sum-of-uniforms",
        title: "Two uniform draws",
        lang: "en",
        source: String.raw`Pick $U$ and $V$ independently and uniformly from $[0,1]$.

$$
\Pr(U+V\le t)=
\begin{cases}
0, & t<0, \\[4pt]
\dfrac{t^2}{2}, & 0\le t\le 1, \\[8pt]
1-\dfrac{(2-t)^2}{2}, & 1<t\le 2, \\[8pt]
1, & t>2.
\end{cases}
$$`,
    },
    {
        id: "green",
        title: "Circulation and area",
        lang: "en",
        source: String.raw`For a smooth vector field $(P,Q)$ on a disk $D$, traverse the boundary $\partial D$ counterclockwise.

$$
\oint_{\partial D} \bigl(P\,\mathrm{d}x+Q\,\mathrm{d}y\bigr)
= \iint_D \left(
  \frac{\partial Q}{\partial x}
  -\frac{\partial P}{\partial y}
\right)\mathrm{d}x\,\mathrm{d}y
$$`,
    },
    {
        id: "sample-mean",
        title: "The sample mean",
        lang: "en",
        source: String.raw`For independent, identically distributed measurements with finite mean $\mu$, the sample average converges almost surely to $\mu$.

$$
\widehat{\mu}_n
= \overline{X}_n
= \frac{1}{n}\underbrace{(X_1+X_2+\cdots+X_n)}_{n\text{ measurements}}
\xrightarrow[n\to\infty]{\text{a.s.}} \mu
$$`,
    },
    {
        id: "alphabets",
        title: "Mathematical alphabets",
        lang: "en",
        source: String.raw`Compare literal Unicode letters such as $𝑥$, $𝐀$ and $ℝ$ with the same forms selected by LaTeX commands.

$$
\begin{array}{ccc}
A B C x y z & \mathrm{ABCxyz} & \mathbf{ABCxyz} \\[6pt]
\mathcal{ABCXYZ} & \mathfrak{ABCxyz} & \mathbb{CNRQZ} \\[6pt]
\mathsf{ABCxyz} & \mathtt{ABCxyz} & \boldsymbol{ABCxyz} \\[6pt]
\alpha\beta\gamma\delta & \epsilon\varepsilon\phi\varphi & \boldsymbol{\alpha\beta\gamma\delta}
\end{array}
$$`,
    },
    {
        id: "set-complements",
        title: "Unions and complements",
        lang: "en",
        source: String.raw`Let $A_i\subseteq U$ for every $i\in I$, and fix a point $x\in U$.

$$
\begin{aligned}
x\in U\setminus\bigcup_{i\in I} A_i
  &\iff \neg\,\bigl(\exists i\in I\colon x\in A_i\bigr) \\[4pt]
  &\iff \forall i\in I,\; x\notin A_i \\[4pt]
  &\iff x\in\bigcap_{i\in I}(U\setminus A_i).
\end{aligned}
$$`,
    },
    {
        id: "poisson",
        title: "Rare events",
        lang: "en",
        source: String.raw`As the number of trials grows, keep the expected count $\lambda>0$ fixed and consider exactly $k$ successes for a fixed integer $k\ge 0$.

$$
\lim_{n\to\infty}
\binom{n}{k}
\left(\frac{\lambda}{n}\right)^{\!k}
\left(1-\frac{\lambda}{n}\right)^{\!n-k}
= \frac{\lambda^k e^{-\lambda}}{k!}
$$`,
    },
    {
        id: "metric-embedding",
        title: "Metric embedding",
        lang: "en",
        source: String.raw`Assign each point $x\in X$ a vector $v_x$ and minimize the total slack in the distance bounds.

$$
\begin{aligned}
\min_{\delta,v}\quad &\sum_{x\in X}\delta_x \\[4pt]
\text{subject to}\quad
  &(1-\delta_x-\delta_y)\,d^2(x,y) \\
  &\qquad\le \lVert v_x-v_y\rVert^2 \\
  &\qquad\le \bigl(c^2+(\delta_x+\delta_y)f(k)\bigr)\,d^2(x,y) \\
  &\qquad \forall x,y\in X, \\[4pt]
  &\delta_x\in[0,1],\quad v_x\in\mathbb R^p
    \qquad \forall x\in X.
\end{aligned}
$$`,
    },
];

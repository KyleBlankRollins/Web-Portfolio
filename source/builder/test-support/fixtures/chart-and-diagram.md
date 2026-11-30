+++
title = "Chart and diagram fixture"
description = "A post with a chart and a diagram, for the builder snapshot"
date = "2026-01-01"
tags = []
+++

<kbr-admonition type="note">
This fixture covers the **block components**.
</kbr-admonition>

<kbr-chart type="stacked-bar" title="Answers by score & stage" description="Share of answers at each stage, score > 2 first" annotate="Chunk" annotate-label="wrong">

| Reader | Stage | Version | 3 quoted | 2 | 1 | 0 wrong |
| --- | --- | --- | --- | --- | --- | --- |
| GLM | Markup | Explicit | 96 | 132 | 0 | 1 |
| GLM | Markup | Prose | 101 | 127 | 1 | 0 |
| GLM | Chunk | Explicit | 80 | 140 | 4 | 6 |
| GLM | Chunk | Prose | 85 | 136 | 5 | 3 |

</kbr-chart>

A paragraph between the components.

<kbr-chart type="dot-plot" title="Gap per stage, without blank lines" description="Prose scored higher." x-label="Markup minus prose">
| Stage | Reader | Gap | 95% low | 95% high |
| --- | --- | --- | --- | --- |
| Markup | GLM | −0.149 | −0.190 | −0.104 |
| Markup | Claude | -0.053 | -0.144 | 0.022 |
</kbr-chart>

<kbr-diagram type="chunk-boundary" cut-label="chunk ends here" caption="Where the chunk boundary falls">

The start of the passage, with a [link to the sources](sources.md).

```js
const before = "chunk one";

const after = "chunk two";
```

---

<kbr-admonition type="tip">The second chunk starts here.</kbr-admonition>

</kbr-diagram>

To document the component, show its markup in a fence:

```html
<kbr-chart type="stacked-bar" title="Example">

| Stage | 3 |
| --- | --- |
| A1 | 1 |

</kbr-chart>
```

A tilde fence works the same:

~~~~html
<kbr-diagram type="chunk-boundary">
~~~
</kbr-diagram>
~~~~

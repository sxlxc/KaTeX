// The wire format produced by tools/mathfont.py. All dimensions are ems,
// percentages are fractions, and keys are characters (including non-BMP).
export interface Construction {
    variants: [character: string, advance: number][];
    parts?: [character: string, start: number, end: number,
        advance: number, extender: boolean][];
    italic?: number;
}

export interface OpenTypeMathFont {
    family: string;
    constants: Record<string, number>;
    glyphs: Record<string, [depth: number, height: number, italic: number,
        skew: number, width: number]>;
    vertical: Record<string, Construction>;
    horizontal: Record<string, Construction>;
    marks?: Record<string, string>;
    extended?: Record<string, boolean>;
    kern?: Record<string, Record<string, [heights: number[], kerns: number[]]>>;
    scriptAlternates?: Record<string, string[]>;
}

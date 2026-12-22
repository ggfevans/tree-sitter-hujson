/**
 * @file HuJSON (JWCC) grammar for tree-sitter
 * @author Max Brunsfeld <maxbrunsfeld@gmail.com> (original tree-sitter-json)
 * @author Amaan Qureshi <amaanq12@gmail.com> (original tree-sitter-json)
 * @author Gareth Evans (HuJSON fork)
 * @license MIT
 *
 * Forked from tree-sitter-json at commit 254c42a6476413b776221e03982ac8ae159eeb72.
 * Modification: commaSep/commaSep1 helpers tolerate an optional trailing comma
 * per the JWCC (JSON With Commas and Comments) specification.
 *
 * Note on string structure: this grammar uses a named `string_content` rule
 * (a repeat1 containing nested `escape_sequence` children), a layout that
 * predates upstream commit 001c28d — upstream now uses a hidden
 * `_string_content` with `string_content`/`escape_sequence` as siblings.
 * The nested shape is a deliberate divergence (zed-hujson queries depend on
 * it); see UPSTREAM-SYNC.md's divergence table. The text runs inside
 * `string_content` are aliased to the anonymous `string_text` leaf so error
 * recovery keeps the text of unclosed strings (see the rule's comment).
 *
 * @see {@link https://github.com/tailscale/hujson|HuJSON}
 * @see {@link https://nigeltao.github.io/blog/2021/json-with-commas-comments.html|JWCC spec}
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

module.exports = grammar({
  name: 'hujson',

  extras: $ => [
    /\s/,
    $.comment,
  ],

  supertypes: $ => [
    $._value,
  ],

  rules: {
    document: $ => optional($._value),

    _value: $ => choice(
      $.object,
      $.array,
      $.number,
      $.string,
      $.true,
      $.false,
      $.null,
    ),

    object: $ => seq(
      '{', commaSep($.pair), '}',
    ),

    pair: $ => seq(
      field('key', $.string),
      ':',
      field('value', $._value),
    ),

    array: $ => seq(
      '[', commaSep($._value), ']',
    ),

    string: $ => choice(
      seq('"', '"'),
      seq('"', $.string_content, '"'),
    ),

    // The literal-text runs are aliased to the anonymous `string_text` node so
    // they are visible (but unnamed) leaves. A hidden leaf costs nothing inside
    // an ERROR, so tree-sitter's recovery would always prefer to drop the text
    // of an unclosed string (`["abc`, `{"k": "abc`) rather than keep it as a
    // `string_content` node or close it with a MISSING `"`. Named trees for
    // valid input are unchanged.
    string_content: $ => repeat1(choice(
      alias(token.immediate(prec(1, /[^\\"\u0000-\u001f]+/)), 'string_text'),
      $.escape_sequence,
    )),

    escape_sequence: _ => token.immediate(seq(
      '\\',
      /(\"|\\|\/|b|f|n|r|t|u[0-9a-fA-F]{4})/,
    )),

    number: _ => {
      const decimalDigits = /\d+/;
      const exponentPart = seq(choice('e', 'E'), optional(choice('+', '-')), decimalDigits);

      const decimalIntegerLiteral = choice(
        seq(optional('-'), '0'),
        seq(optional('-'), /[1-9]/, optional(decimalDigits)),
      );

      const decimalLiteral = choice(
        seq(decimalIntegerLiteral, '.', decimalDigits, optional(exponentPart)),
        seq(decimalIntegerLiteral, optional(exponentPart)),
      );

      return token(decimalLiteral);
    },

    true: _ => 'true',

    false: _ => 'false',

    null: _ => 'null',

    comment: _ => token(choice(
      seq('//', /[^\r\n]*/),
      seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/'),
    )),
  },
});

/**
 * Creates a rule to match one or more occurrences of `rule` separated by
 * commas, with an optional trailing comma (JWCC extension).
 *
 * @param {Rule} rule
 * @returns {SeqRule}
 */
function commaSep1(rule) {
  return seq(rule, repeat(seq(',', rule)), optional(','));
}

/**
 * Creates a rule to optionally match one or more occurrences of `rule`
 * separated by commas, with an optional trailing comma (JWCC extension).
 *
 * @param {Rule} rule
 * @returns {ChoiceRule}
 */
function commaSep(rule) {
  return optional(commaSep1(rule));
}

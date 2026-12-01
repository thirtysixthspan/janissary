# Agent memory

Agent memory is a store that the agents in one harness session share, and a search over it takes a short query. This spec describes the query language first. Later sections add the store, the tool, and the command as their behavior lands.

## Search queries

A query is made of words, quoted phrases, the operators `AND`, `OR`, and `NOT`, and parentheses. Operators count only in capitals, so `and` is an ordinary word. Words written next to each other must all match, so `alpha beta` finds a record that holds both. Parentheses group part of a query, as in `(a OR b) AND c`.

Without parentheses, `NOT` binds tightest, then `AND` (which includes words written next to each other), then `OR`. So `a OR b AND c` finds a record holding `a`, or one holding both `b` and `c`. And `a OR b NOT c` finds a record holding `a`, or one holding `b` but not `c`.

A minus written directly before a word or a quoted phrase reads as `NOT`, so `alpha -beta` and `alpha -"beta"` each find a record holding `alpha` but not `beta`, the same as `alpha NOT beta`. A run of several minus characters before a quoted phrase reads the same way, so `alpha --"beta"` also finds a record holding `alpha` but not `beta`, as `alpha --beta` does. A minus with no operand before it, such as one at the start of a query, at the start of a group, or straight after `OR`, is refused with `dangling operator`, the same as a leading `NOT`. A lone `-` with no letter or digit is dropped as described below, so `alpha - beta` finds a record holding both words. A minus, or a run of several minus characters, written directly before an opening parenthesis negates the group that the parenthesis opens, so `alpha -("beta" OR "gamma")` and `alpha --("beta" OR "gamma")` each find a record holding `alpha` but neither `beta` nor `gamma`, the same as `alpha NOT ("beta" OR "gamma")`. A parenthesis after such a minus that is never closed is refused with `unbalanced parentheses`, the same as one written without a minus. A minus written straight after the opening parenthesis of a negated group has no operand before it, so `alpha -(-"beta")` is refused with `dangling operator`, the same as `alpha (-"beta")`.

A word that ends in `*` is a prefix. It finds a record holding a word that starts with the rest, so `foo*` finds `foo` and `foobar`. A quoted phrase finds its words in that order. A `*` written directly after the closing quote makes the phrase's last word a prefix, so `"exact phrase"*` finds `exact phrase here` but not `exactly phrased`. Only that one `*` belongs to the phrase. Any text after it is read as a separate word, so `"a"*b` searches for a prefix of `a` and for the word `b`.

A word or quoted phrase with no letter or digit, such as `-`, `*`, `"&"`, or `""`, is dropped from the query before the search runs. So `alpha - beta` searches for `alpha` and `beta`, and `alpha "&"` or `alpha ""` searches for `alpha`. A query with no word or phrase left after the drop is refused with `empty query`, the same refusal a blank query gets. A group whose only word or phrase was dropped is refused with `dangling operator`, the same as an empty group `()`.

A query whose parentheses nest more than 100 groups deep is refused with `nested too deeply`. Such a query gets no partial result, and a shallower query is unaffected.

A query longer than 1000 characters is refused with `query too long`, whatever its content. Such a query gets no partial result, and a query of up to 1000 characters is unaffected.

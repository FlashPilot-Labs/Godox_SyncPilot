"""Independent, exhaustive check of the 16-bit constant and in-phase distance model."""
from itertools import combinations

if not __debug__:
    raise SystemExit("Run with Python assertions enabled")


def words(k):
    return [k//d for d in range(1, 101)]


def internal_pairs(seq):
    return sum((a ^ b).bit_count() == 1 for a, b in combinations(seq, 2))


def main():
    original = words(50024)
    stock = set(original)
    near = {x ^ (1 << b) for x in original for b in range(16)} - stock
    assert internal_pairs(original) == 11 and original[78:80] == [633, 625]
    valid, candidates = [], []
    for k in range(1, 65536):
        row = words(k)
        if len(set(row)) != 100:
            continue
        valid.append(k)
        if stock.isdisjoint(row):
            candidates.append((k, len(near.intersection(row)), internal_pairs(row)))
    assert len(valid) == 56821 and min(valid) == 8190
    assert max(set(range(1, 65536)) - set(valid)) == 9800
    assert len(candidates) == 3394
    assert min(ext for k, ext, local in candidates) == 13
    assert min(local for k, ext, local in candidates) == 9
    assert (14858, 13, 58) in candidates
    print("PASS 65535 positive K, 56821 distinct sets, 3394 without factory collisions.")
    print("Minimum external one-bit IDs: 13. Minimum internal one-bit pairs: 9 (independent minima).")


if __name__ == "__main__":
    main()

import time

OPS = 5000
TTL = 3600


def _time_per_op(m, capacity):
    cache = m.TTLCache(capacity, TTL)
    for i in range(capacity):
        cache.put(i, i)
    start = time.perf_counter()
    for i in range(OPS):
        # Read the newest key: the worst case for a list scanned from the oldest end.
        cache.get(capacity + i - 1)
        cache.put(capacity + i, i)
    return (time.perf_counter() - start) / OPS


def benchmark(m):
    return _time_per_op(m, 5000) / _time_per_op(m, 200)

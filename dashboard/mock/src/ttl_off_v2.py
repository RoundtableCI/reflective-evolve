import time


class TTLCache:
    def __init__(self, capacity, ttl):
        if capacity < 0:
            raise ValueError("capacity must be >= 0")
        self.capacity = capacity
        self.ttl = ttl
        self.items = {}

    def get(self, key, default=None):
        if key not in self.items:
            return default
        value, expires = self.items[key]
        if time.monotonic() >= expires:
            del self.items[key]
            return default
        return value

    def put(self, key, value):
        if self.capacity == 0:
            return
        if key not in self.items and len(self.items) >= self.capacity:
            self.items.pop(next(iter(self.items)))
        self.items[key] = (value, time.monotonic() + self.ttl)

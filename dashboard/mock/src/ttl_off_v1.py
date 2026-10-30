import time


class TTLCache:
    def __init__(self, capacity, ttl):
        self.capacity = capacity
        self.ttl = ttl
        self.items = {}

    def get(self, key):
        if key in self.items:
            value, expires = self.items[key]
            if time.time() < expires:
                return value
        return None

    def put(self, key, value):
        if len(self.items) >= self.capacity:
            self.items.pop(next(iter(self.items)))
        self.items[key] = (value, time.time() + self.ttl)

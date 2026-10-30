class LRUCache:
    def __init__(self, capacity):
        self.capacity = capacity
        self.data = {}
        self.order = []

    def put(self, key, value):
        self.data[key] = value
        self.order.append(key)
        if len(self.data) > self.capacity:
            oldest = self.order.pop(0)
            del self.data[oldest]

    def get(self, key, default=None):
        value = self.data.get(key)
        if value is None:
            return default
        self.order.remove(key)
        self.order.append(key)
        return value

    def __contains__(self, key):
        return key in self.data

    def __len__(self):
        return len(self.data)

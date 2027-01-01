import os

# Tests run code written in this repository, so they do not need the container.
os.environ.setdefault("HARNESS_SANDBOX", "unsafe-local")

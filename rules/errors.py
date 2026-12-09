"""异常日志节流：同类异常在时间窗内只记一条，避免刷屏淹没事件流。"""
from config import ERROR_THROTTLE_SEC


class ErrorThrottle:
    def __init__(self, window=ERROR_THROTTLE_SEC, limit=32):
        self.window = window
        self.limit = limit
        self.state = {}  # message -> [窗口起点, 窗口内累计次数]

    def record(self, message, now):
        """返回应记录的 (message, count)；窗口内的重复异常返回 None。"""
        entry = self.state.get(message)
        if entry is None:
            self.state[message] = [now, 1]
            if len(self.state) > self.limit:
                oldest = min(self.state, key=lambda key: self.state[key][0])
                del self.state[oldest]
            return (message, 1)
        if now - entry[0] >= self.window:
            count = entry[1]
            self.state[message] = [now, 1]
            return (message, count)
        entry[1] += 1
        return None

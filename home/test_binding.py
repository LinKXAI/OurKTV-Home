import os,sys
from pathlib import Path
sys.path.insert(0,str(Path(sys.argv[1]).resolve()))
if __name__=='__main__':
    def test_timers():
        import os
        from unittest.mock import patch
        cwd=Path.cwd()
        try:
            import server0111 as service
        finally:
            os.chdir(cwd)
        tv,phone=service.join,service.pin
        with patch.object(service.time,'monotonic',return_value=0) as now:
            first=tv.issue()
            phone.issue()
            assert tv.remaining()==300 and phone.remaining()==120
            now.return_value=120
            assert tv.remaining()==180 and phone.remaining()==0
            now.return_value=299.99
            assert tv.remaining()==1 and tv.take(first) and not tv.take(first)
            tv.issue()
            now.return_value=400
            fresh=tv.issue()
            assert tv.remaining()==300
            now.return_value=700
            assert tv.remaining()==0 and not tv.take(fresh)
            fresh=tv.issue()
            for _ in range(5):assert not tv.take('0000')
            assert not tv.take(fresh)
        print('PASS TV 300s, phone 120s, last second, single use, reissue, expiry and attempt limit')
    test_timers()

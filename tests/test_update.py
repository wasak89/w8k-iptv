import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import update

class CatalogTests(unittest.TestCase):
    def test_redirect_policy(self):
        for u in ['https://unknown.invalid/a','https://user:pass@media.w3.org/a','https://media.w3.org/a?password=test','http://media.w3.org/a']:
            self.assertFalse(update.permitted(u))
        self.assertTrue(update.permitted('https://cdn.c3voc.de/hls/s1/index.m3u8'))

    def test_failures_and_recovery(self):
        with tempfile.TemporaryDirectory() as d, patch.object(update,'OUT',Path(d)), patch.object(update,'discover',return_value=[]), patch.object(update.time,'sleep'):
            with patch.object(update,'probe',return_value='720p'):
                update.main()
            original=(Path(d)/'catalog.json').read_bytes()
            with patch.object(update,'probe',side_effect=ValueError('offline')):
                with self.assertRaises(SystemExit):update.main()
            self.assertEqual(original,(Path(d)/'catalog.json').read_bytes())
            def partial(url):
                if 'w3.org' in url:return '480p'
                raise ValueError('offline')
            with patch.object(update,'probe',side_effect=partial):
                update.main()
                self.assertTrue(any(i['kind']=='live' for i in json.loads((Path(d)/'catalog.json').read_text())['items']))
                update.main()
                self.assertFalse(any(i['kind']=='live' for i in json.loads((Path(d)/'catalog.json').read_text())['items']))
            with patch.object(update,'probe',return_value='720p'):update.main()
            self.assertTrue(any(i['kind']=='live' for i in json.loads((Path(d)/'catalog.json').read_text())['items']))

if __name__=='__main__': unittest.main()

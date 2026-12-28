"""Check the published HTML and feeds without running JavaScript."""
import json
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
HOME = 'https://chengqianhuang.github.io/'


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.links = []
        self.ids = set()
        self.rss = self.canonical = None
        self.feed((ROOT / path).read_text(encoding='utf-8'))
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.add(attrs['id'])
        if tag == 'link' and attrs.get('type') == 'application/rss+xml':
            self.rss = attrs['href']
        if tag == 'link' and attrs.get('rel') == 'canonical':
            self.canonical = attrs['href']
        if tag in ('a', 'img', 'iframe', 'script', 'link'):
            self.links.extend(attrs[key] for key in ('href', 'src') if key in attrs)


class PublicationTests(unittest.TestCase):
    def test_coverage(self):
        entries = []
        for file in ['notes.json', 'posts.json']:
            entries.extend(json.loads((ROOT / file).read_text(encoding='utf-8')))
        entries.sort(key=lambda item: item['date'], reverse=True)
        paths = ['writing/' + (e.get('id') or e['file']) + '/' for e in entries]
        items = ElementTree.parse(ROOT / 'feed.xml').findall('channel/item')
        self.assertEqual([x.findtext('link') for x in items], [HOME+p for p in paths])
        self.assertEqual([x.findtext('title') for x in items], [e['title'] for e in entries])
        archive = Page('writing/index.html')
        sitemap = ElementTree.parse(ROOT / 'sitemap.xml')
        locations = {node.text for node in sitemap.findall('.//{*}loc')}
        for path in paths:
            self.assertIn('/'+path, archive.links)
            self.assertIn(HOME+path, locations)
            page = Page(path+'index.html')
            self.assertEqual(page.canonical, HOME+path)
            self.assertIn('content', page.ids)
            self.assertEqual(page.rss, '/feed.xml')

    def test_internal_links(self):
        pages = [ROOT / 'index.html', *sorted((ROOT / 'writing').rglob('index.html'))]
        for path in pages:
            base = urljoin(HOME, str(path.relative_to(ROOT)))
            for link in Page(path).links:
                url = urlsplit(urljoin(base, link))
                if url.hostname != urlsplit(HOME).hostname:
                    continue
                target = ROOT / url.path.lstrip('/')
                if target.is_dir():
                    target /= 'index.html'
                self.assertTrue(target.is_file(), (path.name, link))
                if url.fragment and url.path.startswith('/writing/'):
                    self.assertIn(url.fragment, Page(target).ids, link)

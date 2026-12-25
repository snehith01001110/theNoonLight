"""Regenerate the static iPhone entry point from the shared site."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://thenoonlight.com/'
template = (ROOT / 'index.html').read_text()


def iphone_page():
    html = template.replace('<body data-routes class="eclipse">', '<body data-routes class="eclipse on-iphone">')
    url = SITE+'iphone/'
    title = 'Noon for iPhone — Reply to Claude Code and Codex remotely'
    description = 'Follow coding agents running on your Mac from your iPhone. Check live terminals, answer questions and approve commands in Noon.'
    html = re.sub('<title>.*?</title>', '<title>'+title+'</title>', html)
    for key, value in [('description',description),('og:title',title),('og:description',description),
                       ('og:url',url),('og:image:alt','Noon for iPhone — Reply from anywhere')]:
        html = re.sub(r'((?:name|property)="'+key+'" content=")[^"]*"',r'\g<1>'+value+'"',html)
    html = html.replace('mac.jpg','iphone.jpg').replace('rel="canonical" href="'+SITE+'"','rel="canonical" href="'+url+'"')
    block = re.search(r'<script type="application/ld\+json">(.+?)</script>',html,re.S)
    data = json.loads(block[1])
    app = data['@graph'][1]
    app.update(name='Noon for iPhone',url=url,description=description,operatingSystem='iOS',
               installUrl='https://github.com/snehith01001110/noon/blob/main/docs/PHONE.md#the-iphone-app',
               softwareRequirements='Noon running on a Mac. Build the iPhone app from source.')
    del app['downloadUrl']
    return html.replace(block[1],json.dumps(data,ensure_ascii=False))


(ROOT / 'iphone/index.html').write_text(iphone_page())

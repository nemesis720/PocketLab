"""Printable A4 export using fonts distributed with Matplotlib."""
import base64
import io
from pathlib import Path
from matplotlib import get_data_path
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from reportlab.lib.pagesizes import A4

for font in ('DejaVuSans', 'DejaVuSansMono'):
    pdfmetrics.registerFont(TTFont(font,str(Path(get_data_path())/'fonts'/'ttf'/(font+'.ttf'))))

def export(doc):
    buf = io.BytesIO()
    w,h = A4
    page = Canvas(buf,pagesize=A4)
    title = doc['title'] or 'Notebook'
    page.setTitle(title)
    y = 0

    def new_page():
        nonlocal y
        if y:
            page.showPage()
        page.setFillColorRGB(.08,.16,.23)
        page.rect(0,h-54,w,54,fill=1,stroke=0)
        page.setFillColorRGB(.74,.97,.55)
        page.setFont('Helvetica-Bold',11)
        page.drawString(34,h-32,'PocketLab')
        page.setFillColorRGB(1,1,1)
        page.setFont('DejaVuSans',10)
        page.drawRightString(w-34,h-32,title[:45])
        page.setFillColorRGB(.3,.39,.47)
        page.setFont('Helvetica',9)
        page.drawString(34,25,'PYTHON    /    NOTEBOOK')
        page.drawRightString(w-34,25,str(page.getPageNumber()))
        y=h-80

    def lines(label,source,shade,color):
        nonlocal y
        first=True
        for raw in source.expandtabs(4).split('\n'):
            for start in range(0,max(1,len(raw)),91):
                if y<63 or (first and y<90):
                    new_page()
                    first=True
                if first:
                    page.setFillColorRGB(*color)
                    page.setFont('Helvetica-Bold',9)
                    page.drawString(34,y,label)
                    y-=19
                    first=False
                page.setFillColorRGB(*shade)
                page.rect(34,y-4,w-68,14,stroke=0,fill=1)
                page.setFillColorRGB(*color)
                page.setFont('DejaVuSansMono',9.2)
                page.drawString(43,y,raw[start:start+91].replace('\r',''))
                y-=14
        y-=13

    new_page()
    for i,c in enumerate(doc['cells'],1):
        code=c['cell_type']=='code'
        lines(f"{i:02}   /   "+('PYTHON' if code else 'MARKDOWN'),c['source'],(.94,.96,.98),(.08,.2,.32))
        for output in c.get('outputs',[]):
            data=output.get('data',{})
            err=output.get('output_type')=='error' or output.get('name')=='stderr'
            text=output.get('text',data.get('text/plain',''))
            if 'traceback' in output:
                text='\n'.join(output['traceback'])
            if text:
                lines('ERROR' if err else 'OUTPUT',''.join(text).rstrip('\n'),(1,.95,.94) if err else (.94,.98,.95),(.6,.12,.12) if err else (.06,.32,.23))
            if 'image/png' in data:
                image=ImageReader(io.BytesIO(base64.b64decode(''.join(data['image/png']))))
                iw,ih=image.getSize()
                scale=min((w-68)/iw,(h-144)/ih,1)
                if y-ih*scale<48:
                    new_page()
                y-=ih*scale
                page.drawImage(image,34,y,iw*scale,ih*scale,mask='auto')
                y-=24
    page.save()
    return buf.getvalue()

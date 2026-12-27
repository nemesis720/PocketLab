"""Optional private-network listener. Pairing controls stay on the desktop."""
import base64, datetime as dt, hashlib, hmac, io, ipaddress, json, os, secrets, socket, ssl, threading, time
from pathlib import Path
from http.server import ThreadingHTTPServer
import psutil

PORT = 8766
private = [ipaddress.ip_network(n) for n in ('192.168.0.0/16','10.0.0.0/8','172.16.0.0/12')]
def addresses():
    try:
        groups=psutil.net_if_addrs().values()
    except OSError:
        return []
    return sorted({a.address for group in groups for a in group
                   if a.family == socket.AF_INET and any(ipaddress.ip_address(a.address) in n for n in private)},
                  key=lambda ip: not ip.startswith('192.168.'))

def digest(data):
    return hashlib.sha256(data).hexdigest()

def write(path, data):
    tmp = path.with_suffix('.tmp')
    with os.fdopen(os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_TRUNC,0o600),'wb') as f:
        f.write(data)
    tmp.replace(path)

def identity(folder):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization as ser
    from cryptography.hazmat.primitives.asymmetric import ec
    path = folder/'identity.pem'
    if not path.exists():
        key = ec.generate_private_key(ec.SECP256R1())
        name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME,'PocketLab')])
        now = dt.datetime.now(dt.timezone.utc)
        cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name)
                .public_key(key.public_key()).serial_number(x509.random_serial_number())
                .not_valid_before(now-dt.timedelta(days=1)).not_valid_after(now+dt.timedelta(days=3650))
                .sign(key,hashes.SHA256()))
        write(path, key.private_bytes(ser.Encoding.PEM,ser.PrivateFormat.PKCS8,ser.NoEncryption())+
              cert.public_bytes(ser.Encoding.PEM))
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.minimum_version = ssl.TLSVersion.TLSv1_2
    ctx.load_cert_chain(path)
    return ctx, x509.load_pem_x509_certificate(path.read_bytes()).fingerprint(hashes.SHA256()).hex()

class Listener(ThreadingHTTPServer):
    def get_request(self):
        sock,addr = super().get_request()
        sock.settimeout(20)
        return self.ctx.wrap_socket(sock,server_side=True,do_handshake_on_connect=False),addr
    def handle_error(self, request, client_address):
        import sys
        if not isinstance(sys.exc_info()[1], OSError):
            super().handle_error(request,client_address)

class Wireless:
    def __init__(self, handler):
        self.handler = handler
        self.lock = threading.RLock()
        self.server = None
        self.secret = self.token = self.ip = ''
        self.until = 0
        folder = Path(os.getenv('LOCALAPPDATA') or Path.home())/'PocketLab'/digest(str(Path(__file__).resolve()).encode())[:16]
        self.state = folder/'phone.json'
        try:
            if self.state.exists():
                saved = json.loads(self.state.read_bytes())
                self.token = saved['hash']
                if self.token:
                    self.start(saved['ip'])
        except Exception as e:
            print('Wi-Fi inactive. Open Runtime > Pair phone.',e)
    def start(self,ip):
        if ip not in addresses():
            raise ValueError('Select the PC address on your home network.')
        if self.ip == ip and self.server:
            return
        self.state.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
        ctx,self.pin = identity(self.state.parent)
        new = Listener((ip,PORT),self.handler)
        new.ctx = ctx
        self.stop()
        self.server = new
        self.ip = ip
        threading.Thread(target=new.serve_forever,args=(.1,),daemon=True).start()
    def stop(self):
        self.secret = self.ip = ''
        if self.server:
            self.server.shutdown()
            self.server.server_close()
            self.server = None
    def expire(self):
        with self.lock:
            if time.monotonic() >= self.until:
                self.secret = ''
                if not self.token:
                    self.stop()
    def control(self,data):
        with self.lock:
            action = data.get('action')
            result = {}
            if action=='revoke':
                self.state.unlink(missing_ok=True)
                self.token = ''
                self.stop()
            elif action=='cancel':
                self.secret = ''
                if not self.token:
                    self.stop()
            elif action=='create':
                import qrcode
                self.start(data.get('ip'))
                self.secret = secrets.token_urlsafe(32)
                self.until = time.monotonic()+120
                qr = qrcode.make(f'PL1|{self.ip}|{self.pin}|{self.secret}')
                buf = io.BytesIO()
                qr.save(buf,format='PNG')
                result['image'] = base64.b64encode(buf.getvalue()).decode()
                timer = threading.Timer(121,self.expire)
                timer.daemon = True
                timer.start()
            return dict(result,addresses=addresses(),ip=self.ip,paired=bool(self.token),
                        pending=bool(self.secret and time.monotonic()<self.until))
    def authenticate(self,req):
        with self.lock:
            if req.server is not self.server or req.headers.get('Host')!=f'{self.ip}:{PORT}':
                return False
            auth = req.headers.get('Authorization','').encode('utf8')
            if req.path=='/pair' and req.command=='POST':
                if self.secret and time.monotonic()<self.until and hmac.compare_digest(auth,('Pair '+self.secret).encode()):
                    value = secrets.token_urlsafe(32)
                    hashed = digest(('Bearer '+value).encode())
                    write(self.state,json.dumps(dict(ip=self.ip,hash=hashed)).encode())
                    self.token = hashed
                    self.secret = ''
                    return value
                return False
            return bool(self.token and req.path!='/wireless' and hmac.compare_digest(digest(auth),self.token))

    def logout(self,req):
        # Authorize and remove this token as a single operation. A stale phone
        # must never revoke a later pairing, even if both arrive together.
        with self.lock:
            if not self.authenticate(req):
                return False
            self.state.unlink(missing_ok=True)
            self.token = ''
            if not self.secret:
                self.stop()
            return True

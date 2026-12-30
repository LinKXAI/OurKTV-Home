import ssl,ctypes as c,os,secrets,hashlib,tempfile
def issue():
 lib=c.CDLL('libcrypto-3.dll' if os.name=='nt' else 'libcrypto.so.3')
 P=c.c_void_p;I=c.c_int;S=c.c_char_p;L=c.c_long
 def f(name,out,*args):
  fn=getattr(lib,name);fn.argtypes=[t for t,v in args];fn.restype=out
  r=fn(*(v for t,v in args))
  if not r:raise RuntimeError(name)
  return r
 key=P(f('EVP_PKEY_Q_keygen',P,(P,None),(S,None),(S,b'EC'),(S,b'prime256v1')))
 cert=P(f('X509_new',P))
 f('X509_set_version',I,(P,cert),(L,2))
 f('ASN1_INTEGER_set',I,(P,f('X509_get_serialNumber',P,(P,cert))),(L,1+secrets.randbelow(1000000000)))
 for part,t in [('Before',-86400),('After',315360000)]:
  f('X509_gmtime_adj',P,(P,f('X509_getm_not'+part,P,(P,cert))),(L,t))
 name=f('X509_get_subject_name',P,(P,cert))
 f('X509_NAME_add_entry_by_txt',I,(P,name),(S,b'CN'),(I,0x1001),(S,b'OURKTV Home'),(I,-1),(I,-1),(I,0))
 f('X509_set_issuer_name',I,(P,cert),(P,name))
 f('X509_set_pubkey',I,(P,cert),(P,key))
 f('X509_sign',I,(P,cert),(P,key),(P,f('EVP_sha256',P)))
 bio=f('BIO_new',P,(P,f('BIO_s_mem',P)))
 f('PEM_write_bio_X509',I,(P,bio),(P,cert))
 f('PEM_write_bio_PrivateKey',I,(P,bio),(P,key),(P,None),(P,None),(I,0),(P,None),(P,None))
 buf=c.create_string_buffer(8192);n=f('BIO_read',I,(P,bio),(P,buf),(I,8192))
 return buf.raw[:n]
def context(folder):
 pem=folder/'tls.pem'
 if not pem.exists():
  with tempfile.NamedTemporaryFile(dir=folder,delete=False) as out:out.write(issue())
  os.replace(out.name,pem)
 ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);ctx.load_cert_chain(pem)
 cert=pem.read_text().split('-----END CERTIFICATE-----')[0]+'-----END CERTIFICATE-----'
 return ctx,hashlib.sha256(ssl.PEM_cert_to_DER_cert(cert)).hexdigest()

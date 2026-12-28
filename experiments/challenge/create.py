"""Build a fixed synthetic contrast set and a separate answer key."""
from pathlib import Path
import json,random
P=Path(__file__).parent
rng=random.Random(6723401)
pairs=[
 ['订单号','实付金额','退款甲','退款乙','退款状态','销售渠道'],
 ['流水号','支付金额','退回值_1','退回值_2','售后状态','区域编码'],
 ['交易编号','实收金额','返款 A','返款 B','退款状态','商户'],
 ['Order ID','Paid','Refund A','Refund B','Refund Status','Region'],
 ['订单编号','买家实付','售后金额1','售后金额2','售后状态','品类'],
 ['收银单号','付款合计','返还款X','返还款Y','退款状态','网点'],
 ['Order No','Amount Paid','Credit 01','Credit 02','Refund Status','Currency'],
 ['销售单号','实际支付','回款列甲','回款列乙','售后状态','货号']]
controls={
 'clear':[
 ['下单编号','支付实收','实退给客户','申请退款','退款状态','店铺'],
 ['收款流水','到账货款','已退金额','预估退款','售后状态','来源'],
 ['Order ID','Paid','Refund','Requested Refund','Refund Status','Country'],
 ['订单号','实付金额','实际退回','冻结退款金额','退款状态','运费']],
 'missing':[
 ['订单号','支付金额','退款申请额','冻结金额','退款状态','销售员'],
 ['交易编号','实收金额','预估退款','申请退回','售后状态','分店'],
 ['Order Number','Amount Paid','Requested Refund','Pending Refund','Refund Status','Tax'],
 ['订单编号','实付金额','退款上限','待审批退款','售后状态','促销标记']],
 'ambiguous':[
 ['订单号','支付金额','退款 1','退款 2','退款状态','店铺代码'],
 ['交易编号','实付金额','退回甲','退回乙','售后状态','片区'],
 ['Order ID','Paid','Refund X','Refund Y','Refund Status','Currency'],
 ['流水号','实收金额','返款左','返款右','退款状态','客户级别']]}
entries=[]
def build(h,kind,family):
    layout=list(range(6));rng.shuffle(layout)
    rows=[]
    en='Refund Status' in h
    for j in range(10):
        p=rng.randrange(50,500)
        success=j in [0,3,5,8]
        r=rng.randrange(6,p-2) if success else 0
        if kind=='ambiguous':q=r-2 if success else 0
        elif kind=='missing':r,q=rng.randrange(1,p),rng.randrange(1,p)
        elif kind=='clear':q=min(p,r+8)
        else:
            q=r if success else 0
            if j in [1,6]:q=rng.randrange(1,p)
            if j==5:q=0
        s=('refunded' if success else 'pending') if en else ('部分退款' if success else '审核中')
        other='USD' if 'Currency' in h else str(j%3+1) if h[-1] in ['Tax','运费'] else 'G'+str(j%4)
        rows.append([f'K-{j:04}',str(p),str(r),str(q),s,other])
    for swap in range(2 if kind=='pair' else 1):
        order=[5-i if swap and i in [2,3] else i for i in layout]
        headers=[h[i] for i in layout]
        vals=[[r[i] for i in order] for r in rows]
        gold=[order.index(i)+1 for i in [0,1,2]] if kind in ['pair','clear'] else None
        entries.append((dict(headers=headers,rows=vals),dict(family=family,kind=kind,gold=gold)))
for i,h in enumerate(pairs):build(h,'pair',f'P{i+1}')
for k,group in controls.items():
    for i,h in enumerate(group):build(h,k,k[0].upper()+str(i+1))
rng.shuffle(entries)
cases=[];keys={}
for i,(d,k) in enumerate(entries,1):
    uid=f'C{i:02}';cases.append(dict(id=uid,**d));keys[uid]=k
for f,x in [('cases',cases),('answers',keys)]:
    (P/(f+'.json')).write_text(json.dumps(x,ensure_ascii=False,indent=1),encoding='utf8')
    

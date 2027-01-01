"""High-roof shuttle used at both Dipati Ukur travel terminals."""
from dago_kit import D, H, K, S, W, block, box, label, part, pos, solid, tube
from juanda_street import facing

WHITE, BLUE = 'f7f7ee', '143d87'


def shuttle(x,y,angle,number,*,retail=False):
    """High roof travel van, rear doors facing the street."""
    with facing(x,y,0,angle):
        def shell():
            rings=[(.36,.94,2.65),(.58,1,2.76),(1.33,1,2.76),(2.16,.923,2.69),(2.38,.872,2.59),(2.47,.76,2.44)]
            vs=[]
            for z,u,v in rings:
                for a,b in [(-u+.17,-v),(u-.17,-v),(u,-v+.17),(u,v-.23),
                            (u-.18,v),(-u+.18,v),(-u,v-.23),(-u,-v+.17)]:
                    vs.append(pos(a,b-(max(z-1.33,0)*.55 if b>0 else 0),z))
            faces=[(8*j+i,8*j+(i+1)%8,8*j+(i+1)%8+8,8*j+i+8) for j in range(5) for i in range(8)]
            part('Hiace',vs,faces+[tuple(range(40,48))],WHITE,'Satin')
        shell()
        block(0,0,.373,1.83,5.19,.222,K)
        for side in [-1,1]:
            for axle in [-1.63,1.77]:
                a=side*.78
                for outside,r,c in [(1.046,.368,'222123'),(1.061,.215,'989792'),(1.075,.128,'4c5052'),(1.081,.066,S)]:
                    tube('Ban',(a,axle,.41),(side*outside,axle,.41),r,c,16)
            # Project the swept bands onto the vertical side, under tinted glass.
            colors=['b12859','ce386a','f09aa7','d44164'] if retail else ['e4ad50','443076','245eac','d44164']
            for j,c in enumerate(colors):
                t=-2.46+j*.406
                for k in range(6):
                    def pt(f,d):
                        return pos(side*(1.006-.137*max(0,f-.48)),t+f*f*1.55+d,.61+1.49*f)
                    vertices=[pt(k/6,0),pt(k/6,.37),pt((k+1)/6,.37),pt((k+1)/6,0)]
                    part('Livery',vertices,[(0,1,2,3) if side==1 else (3,2,1,0)],c)
            for a,b in [(-2.51,-1.23),(-1.17,.13),(.19,1.27),(1.35,2.02)]:
                vs=[pos(side*u,v,h) for u,v,h in [(1.025,a,1.31),(1.025,b,1.31),(.962,b,2.018),(.962,a,2.018)]]
                part('Kaca film',vs,[(0,1,2,3) if side==1 else (3,2,1,0)],'192734','Satin')
            block(side*1.01,1.55,1.13,.06,.24,.054,K)
            block(side*1.072,2.02,1.57,.158,.183,.283,D)
            block(side*.847,-2.692,.924,.192,.158,.54,'b9292e')
            block(side*.847,-2.78,.964,.15,.036,.114,H)
            block(side*.722,2.68,.845,.398,.158,.18,H)
        box('Kaca depan',0,2.51,1.716,1.79,.087,.8,'273340','Satin',lean=(0,-.52))
        box('Kaca belakang',0,-2.752,1.672,1.62,.063,.727,'15232e','Satin',lean=(0,.056))
        block(0,-2.697,2.178,1.588,.066,.226,'be2457' if retail else BLUE)
        label('rabbani' if retail else 'LUXURY SHUTTLE',0,-2.742,2.178,1.308,.104,W)
        block(0,-2.761,.526,1.853,.109,.111,D)
        block(0,-2.77,1.124,.474,.041,.052,K)
        block(0,-2.776,.827,.488,.02,.144,'e4ae41')
        label('rabbani' if retail else 'PARIWISATA',0,-2.787,.657,.763,.067,D)
        label('DU '+str(number),-.52,-2.78,1.16,.344,.079,K)
    solid(x,y,2,5.51,angle)

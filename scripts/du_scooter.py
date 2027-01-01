"""Detailed parked scooter shared by Kamdag and the Dipati Ukur stalls."""
from math import cos, sin, tau
from mathutils import Matrix
import du_blender as model
from dago_kit import box, panel, part, pos, tube
from juanda_street import facing

DARK, METAL, WHITE = '202832', '9ba4a8', 'eeeae1'


def shell(name,slices,c,n=10,finish='Satin'):
    # Horizontal elliptical sections in the scooter's local coordinates.
    points=[pos(x+rx*cos(i*tau/n),y+ry*sin(i*tau/n),z)
            for x,y,z,rx,ry in slices for i in range(n)]
    last=len(points)-n
    faces=[tuple(reversed(range(n))),tuple(range(last,last+n))]
    for v in range(0,last,n):
        faces.extend((v+i,v+(i+1)%n,v+(i+1)%n+n,v+i+n) for i in range(n))
    part(name,points,faces,c,finish)


def scooter_mesh(x,y,floor,yaw,i,pitch=0):
    c=['23282f','943639','181c23','e1dcca','52565b','24252b','304f6d','21232a','bbb9ac'][i%9]
    tyre,steel,trim='1b1b1e','888782','35363a'
    with facing(x,y,floor,yaw):
        # Rotate the entire scooter around the site's cross-slope axis.
        # Both tyres touch the same plane, including diagonally parked bikes.
        if pitch:
            slope=Matrix.Rotation(pitch,3,'Y')
            model.u,model.v,model.up = (slope @ axis for axis in (model.u,model.v,model.up))
        for t in (-.621,.621):
            tube('Ban',(-.073,t,.251),(.073,t,.251),.25,tyre,16)
            tube('Pelek',(-.077,t,.251),(.077,t,.251),.156,steel,12,'Satin')
            tube('Cakram',(-.082,t,.251),(.082,t,.251),.135,trim,12)
            tube('Poros',(-.103,t,.251),(.103,t,.251),.056,steel,8)
            # Cast alloy wheel faces on the exposed sides of the hub.
            verts,faces=[],[]
            for s in (-1,1):
                for j in range(5):
                    a=j*tau/5+i*.321
                    base=len(verts)
                    verts.extend(pos(s*.086,t+r*cos(a+v),.251+r*sin(a+v))
                                 for r,v in [(.052,-.23),(.154,.06),(.154,.168),(.052,.184)])
                    faces.append(tuple(base+k for k in (range(4) if s>0 else reversed(range(4)))))
            part('Ruji',verts,faces,'959590','Satin')
        box('Dek',0,.031,.274,.391,1.157,.099,trim)
        tube('Standar',(-.122,-.159,.29),(-.237,-.294,.015),.018,steel,6)
        box('Tapak',-.237,-.294,.018,.055,.113,.039,trim)
        shell('Sepatbor',[(0,.646,.466,.094,.216),(0,.645,.532,.123,.163),
                          (0,.601,.569,.089,.09)],c,8)
        for s in [-1,1]:
            tube('Garpu',(s*.095,.621,.251),(s*.095,.376,.803),.027,steel,6)
            tube('Shock',(s*.112,-.621,.251),(s*.157,-.433,.625),.032,steel,6)
        tube('Knalpot',(.173,-.135,.226),(.191,-.751,.365),.079,'565860',7,'Satin')
        shell('Bodi',[(0,-.317,.344,.164,.343),(0,-.38,.622,.245,.497),
                       (0,-.429,.712,.221,.451)],c)
        shell('Pelana',[(0,-.406,.668,.215,.465),(0,-.429,.773,.218,.453),
                         (0,-.439,.803,.176,.388)],'26282a')
        shell('Tameng',[(0,.449,.293,.186,.152),(0,.573,.699,.234,.155),
                        (0,.441,.892,.166,.164),(0,.377,1.005,.111,.129)],c,8)
        box('Lampu depan',0,.667,.776,.248,.056,.103,'d9dccd','Satin',lean=(0,-.08))
        box('Lampu rem',0,-.872,.642,.211,.041,.072,'b02929','Satin')
        for s in (-1,1):
            box('Sein',s*.135,-.855,.642,.046,.046,.059,'df8a40','Satin')
            tube('Begel',(s*.187,-.55,.737),(s*.156,-.839,.774),.016,steel,5)
        tube('Begel',(-.156,-.839,.774),(.156,-.839,.774),.016,steel,5)
        plate,ink=('252935','aeb3b6') if i%3 else ('dedacd','30333b')
        box('Plat',0,-.881,.529,.248,.034,.121,plate,lean=(0,-.028))
        for j,dx in enumerate((-.101,-.054,-.024,.006,.059,.091)):
            panel('Nomor',dx,-.902,.542,.013+j%3*.004,.045-.004*((i+j)%3),ink)
        panel('Masa berlaku',0,-.911,.492,.076,.009,ink)
        tube('Setang',(-.356,.351,.959),(.356,.351,.959),.035,DARK,6)
        for s in [-1,1]:
            tube('Spion',(s*.237,.389,.968),(s*.342,.393,1.18),.011,METAL,5)
            tube('Cermin',(s*.342,.412,1.182),(s*.342,.366,1.182),.068,trim,7)
            tube('Kaca',(s*.342,.365,1.182),(s*.342,.361,1.182),.057,'a8bfcd',7)
        if i%4!=2:
            px=.198 if i%3 else -.172
            base=1.006 if i%3 else .989
            color=['bababa','213348','1b1d22','eae6db','a02926','49695e','e5b32c'][i%7]
            shell('Helm',[(px,.352,base,.143,.152),(px,.353,base+.144,.157,.18),
                           (px,.35,base+.236,.132,.147),(px,.348,base+.279,.078,.086)],color)
            shell('Visor',[(px,.509,base+.048,.127,.061),(px,.486,base+.179,.122,.063)],'34404a',8)
            if i%3!=1:
                shell('Lis helm',[(px,.353,base+.116,.158,.181),
                                  (px,.353,base+.141,.161,.183)],'e8e6df' if i%2 else DARK)
            box('Stiker helm',px,.177,base+.133,.084,.012,.047,WHITE if i%2 else DARK)

#include <algorithm>
#include <cmath>
#include <complex>
#include <iomanip>
#include <iostream>
#include <random>
#include <stdexcept>
#include <string>
#include <vector>
using namespace std;
using Z=complex<double>;
constexpr double pi=3.14159265358979323846, eps=.05;
struct Star {double x,y,u,v,ax=0,ay=0;};
struct Mesh {
  int n; double dr;
  vector<double> kernel,radial;
  vector<Z> mass,potential,slope;
  explicit Mesh(int n):n(n),dr(24.0/(n-1)),kernel(n*n),radial(n*n),mass(n),potential(n),slope(n) {
    constexpr int nt=1024;
    vector<double> cos1(nt),cos2(nt);
    for(int k=0;k<nt;k++){
      double t=2*pi*(k+.5)/nt; cos1[k]=cos(t); cos2[k]=2*cos1[k]*cos1[k]-1;
    }
    for(int i=1;i<n;i++)for(int j=1;j<n;j++){
      double r=i*dr,s=j*dr,K=0,D=0;
      for(int k=0;k<nt;k++){
        double d=1/sqrt((r-s)*(r-s)+2*r*s*(1-cos1[k])+eps*eps);
        K+=cos2[k]*d; D-=cos2[k]*(r-s*cos1[k])*d*d*d;
      }
      kernel[i*n+j]=K/nt; radial[i*n+j]=D/nt;
    }
  }
  pair<int,double> cell(double r) const {
    double z=min(r/dr,double(n-1));
    int i=min(int(z),n-2);
    return {i,z-i};
  }
  void forces(vector<Star>& p,double w,bool live){
    if(live){
      fill(mass.begin(),mass.end(),Z{});
      for(const auto& s:p) {
        double r2=s.x*s.x+s.y*s.y,r=sqrt(r2);
        auto [i,t]=cell(r);
        Z b=w/r2*Z{s.x*s.x-s.y*s.y,-2*s.x*s.y};
        mass[i]+=(1-t)*b; mass[i+1]+=t*b;
      }
      for(int i=0;i<n;i++){
        Z K{},D{};
        for(int j=1;j<n;j++){K+=kernel[i*n+j]*mass[j];D+=radial[i*n+j]*mass[j];}
        potential[i]=K;slope[i]=D;
      }
    }
    for(auto& s:p){
      double r2=s.x*s.x+s.y*s.y,r=sqrt(r2);
      double ar=-1/r, at=0;
      if(live){
        auto [i,t]=cell(r);
        Z z=Z{s.x*s.x-s.y*s.y,2*s.x*s.y}/r2;
        ar+=2*real(z*((1-t)*slope[i]+t*slope[i+1]));
        at-=4/r*imag(z*((1-t)*potential[i]+t*potential[i+1]));
      }
      s.ax=(ar*s.x-at*s.y)/r;s.ay=(ar*s.y+at*s.x)/r;
    }
  }
};
pair<vector<Star>,double> sample(int N,int seed,bool grooved){
  mt19937_64 rng(seed);uniform_real_distribution<double> U(0,1);
  double sigma=1/sqrt(12.44);
  normal_distribution<double> radialVel(0,sigma);
  gamma_distribution<double> tangential2(12.44/2,2*sigma*sigma);
  constexpr int copies=8;
  vector<Star> out;out.reserve(N);int trials=0;
  while(int(out.size())<N){
    ++trials;
    double r=23*U(rng),vr=radialVel(rng),vt=sqrt(tangential2(rng)),l=r*vt;
    double e=log(r)+.5*(vr*vr+vt*vt);
    if(l>=23 || e>=log(23.0)+l*l/(2*23*23))continue;
    double accept=1/((1+pow(l,-4))*(1+pow(l/15.0,6)));
    if(grooved)accept*=1-.4*.04/(pow(l-6.5,2)+.04);
    if(U(rng)>accept)continue;
    double base=2*pi*U(rng);
    for(int j=0;j<copies;j++){
      double phi=base+2*pi*j/copies;
      phi+=.0005*sin(2*phi)*exp(-pow((l-6.5)/2,2));
      double c=cos(phi),s=sin(phi);
      out.push_back({r*c,r*s,vr*c-vt*s,vr*s+vt*c});
    }
  }
  return {move(out),11.5*(N/copies)/trials};
}
double energyBarrier(double x){return log(x)+.5/(x*x);}
double rootAt(double u,double lo,double hi,bool increasing){
  for(int k=0;k<58;k++){
    double x=.5*(hi+lo);
    if((energyBarrier(x)<u)==increasing)lo=x;else hi=x;
  }
  return .5*(lo+hi);
}
double radicalInverse(unsigned i,unsigned base){
  double ans=0,s=1;
  while(i){s/=base;ans+=s*(i%base);i/=base;}
  return ans;
}
struct Orbit {
  double u,xp,xa,total=0;
  vector<double> cdf;
  Orbit(double E,int n):u(E),xp(rootAt(u,.001,1,false)),xa(rootAt(u,1,exp(u),true)),cdf(n+1){
    for(int i=0;i<n;i++) {
      double th=pi*(i+.5)/n;
      double A=(xa-xp)/2,x=xp+A*(1-cos(th));
      total+=A*sin(th)/sqrt(2*(u-energyBarrier(x)));
      cdf[i+1]=total;
    }
    total*=pi/n;
  }
  pair<double,double> phase(double t) const {
    bool outward=t<.5; double p=(outward?t:1-t)*2*cdf.back();
    auto it=upper_bound(cdf.begin(),cdf.end(),p);
    size_t j=min(size_t(it-cdf.begin()-1),cdf.size()-2);
    double f=(p-cdf[j])/(cdf[j+1]-cdf[j]);
    double theta=pi*(j+f)/(cdf.size()-1), x=xp+(xa-xp)/2*(1-cos(theta));
    return {x,(outward?1:-1)*sqrt(max(0.0,2*(u-energyBarrier(x))))};
  }
};
pair<vector<Star>,double> sampleQuiet(int N,int seed,bool grooved){
  constexpr int lSteps=23000,eSteps=4096,copies=8;
  constexpr double dL=.001,du=4.0/eSteps,q1=12.44;
  vector<double> lcdf(lSteps+1),ecdf(eSteps+1);
  auto H=[grooved](double l){
    double h=1/((1+pow(l,-4))*(1+pow(l/15.0,6)));
    return grooved?h*(1-.4*.04/(pow(l-6.5,2)+.04)):h;
  };
  for(int i=0;i<lSteps;i++)lcdf[i+1]=lcdf[i]+dL*H((i+.5)*dL);
  auto massL=[&lcdf](double l){
    double z=l/dL; int i=min(int(z),lSteps-1);
    return lcdf[i]+(z-i)*(lcdf[i+1]-lcdf[i]);
  };
  double normE=0;
  for(int i=0;i<eSteps;i++){
    double u=.5+du*(i+.5);
    Orbit o(u,128);
    double w=du*exp(-q1*(u-.5))*o.total;
    ecdf[i+1]=ecdf[i]+w*massL(23/o.xa);
    normE+=w;
  }
  double invV=sqrt(q1/2)*exp(lgamma((q1-1)/2)-lgamma(q1/2));
  double mass=.5*invV*ecdf.back()/normE;
  mt19937_64 rng(seed);uniform_real_distribution<double> U(0,1);
  double shiftE=U(rng),shiftL=U(rng),shiftT=U(rng),shiftPhi=U(rng);
  vector<Star> out;out.reserve(N);
  for(int k=0;k<N/copies;k++){
    double ep=(k+shiftE)/(N/copies)*ecdf.back();
    size_t i=upper_bound(ecdf.begin(),ecdf.end(),ep)-ecdf.begin()-1;
    double u=.5+du*(i+(ep-ecdf[i])/(ecdf[i+1]-ecdf[i]));
    Orbit o(u,128);
    double lp=fmod(radicalInverse(k+1,2)+shiftL,1.0)*massL(23/o.xa);
    size_t j=upper_bound(lcdf.begin(),lcdf.end(),lp)-lcdf.begin()-1;
    double l=dL*(j+(lp-lcdf[j])/(lcdf[j+1]-lcdf[j]));
    auto [x,vr]=o.phase(fmod(radicalInverse(k+1,3)+shiftT,1.0));
    double r=x*l,vt=1/x;
    double base=2*pi*fmod(radicalInverse(k+1,5)+shiftPhi,1.0);
    for(int j=0;j<copies;j++){
      double phi=base+2*pi*j/copies;
      phi+=.0005*sin(2*phi)*exp(-pow((l-6.5)/2,2));
      double c=cos(phi),s=sin(phi);
      out.push_back({r*c,r*s,vr*c-vt*s,vr*s+vt*c});
    }
  }
  return {move(out),mass};
}
void report(const vector<Star>& p,double t) {
  Z spiral{},bar{};
  Z band[32]{}; int count[32]{};
  for (auto& q : p) {
    double r2=q.x*q.x+q.y*q.y, r=sqrt(r2);
    int i=int(floor((r-2)*4));
    if(i>=0 && i<32){band[i]+=Z{q.x*q.x-q.y*q.y,2*q.x*q.y}/r2; ++count[i];}
  }
  cout << "[" << t;
  for(int i=0;i<32;i++) {
    Z a=count[i]? band[i]/double(count[i]):Z{};
    cout << "," << lround(real(a)*100000) << "," << lround(imag(a)*100000);
  }
  cout << "]\n";
  return;
  double totalE=0,totalL=0,maxR=0; size_t outside=0;
  size_t ring[7]={};
  Z phases[7]={};
  for(const auto& s:p){
    double r2=s.x*s.x+s.y*s.y,r=sqrt(r2);
    maxR=max(maxR,r);outside+=r>=24;
    Z a=Z{s.x*s.x-s.y*s.y,2*s.x*s.y}/r2;
    bar+=a;
    spiral+=a*polar(1.0,4*log(r));
    int bin=int(floor((r-2)/1.0));
    if(bin>=0&&bin<7){phases[bin]+=a;ring[bin]++;}
    totalE+=log(r)+.5*(s.u*s.u+s.v*s.v);
    totalL+=s.x*s.v-s.y*s.u;
  }
  double N=p.size();cout<<t<<','<<abs(spiral)/N<<','<<arg(spiral)<<','<<abs(bar)/N<<','<<totalE/N<<','<<totalL/N<<','<<maxR<<','<<outside;
  for(int i=0;i<7;i++)cout<<','<<(ring[i] ? abs(phases[i])/ring[i] : 0)<<','<<arg(phases[i])/2;
  cout<<'\n';
}
int main(int argc,char** argv){
  if(argc != 8)throw invalid_argument("usage: solver N dt end grid seed active|frozen groove|smooth");
  int N=stoi(argv[1]),gn=stoi(argv[4]),seed=stoi(argv[5]);
  double dt=stod(argv[2]),end=stod(argv[3]);
  string force=argv[6],groove=argv[7];
  if(N<8||N%8||dt<=0||end<=0||gn<4||(force!="active"&&force!="frozen")||(groove!="groove"&&groove!="smooth"))throw invalid_argument("invalid benchmark parameters");
  bool live=force=="active";
  auto [p,mass]=sampleQuiet(N,seed,groove=="groove");
  cerr<<"N="<<N<<" mass="<<mass<<" dt="<<dt<<" end="<<end<<" grid="<<gn<<" force="<<force<<" df="<<groove<<" seed="<<seed<<'\n';
  Mesh mesh(gn);mesh.forces(p,mass/N,live);
  cout<<setprecision(10);
  
  report(p,0);
  int steps=lround(end/dt), every=max(1,int(lround(1/dt)));
  for(int step=1;step<=steps;step++){
    for(auto& s:p){s.u+=.5*dt*s.ax;s.v+=.5*dt*s.ay;s.x+=dt*s.u;s.y+=dt*s.v;}
    mesh.forces(p,mass/N,live);
    for(auto& s:p){s.u+=.5*dt*s.ax;s.v+=.5*dt*s.ay;}
    if(step%every==0||step==steps)report(p,step*dt);
  }
}


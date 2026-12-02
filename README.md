# 日时 · Solar Clock

浏览器本地计算的三时钟页面；支持 Node.js 20+ 自托管，无 npm 运行依赖。

## 启动

```sh
npm start
# 默认 http://localhost:3000
# 自定义端口：PORT=8080 npm start
npm test
```

dist/ 不入库，克隆后先构建再启动（仅复制静态文件，无需联网）：

```sh
npm run build
```

也可将 dist/ 直接交给 Caddy/Nginx 等静态服务器。定位需 HTTPS 或 localhost；普通 HTTP 的远程页面可能无法调用 GPS。Node 服务用于轻量自托管，公网部署建议通过 HTTPS 反向代理。

## 三种显示

1. 当地法定时间：IANA 时区 + Intl，按日期自动处理夏令时。中国的北京时间是 Asia/Shanghai；美国按各地区时区分别处理。
2. 真太阳时：UTC + 4×东经度 + 均时差。均时差、太阳赤纬采用 NOAA/Meeus 公式。
3. 纬度调整参考时：真太阳时 − Δ，Δ = clamp((当地昼长−同日赤道昼长)/2×强度, ±上限)。默认强度 25%，上限 60 分钟，可关闭；这是人为设计的实验模型，不是医学上的最佳睡眠时间模型。

卡片大钟始终实时更新。卡片下方计算选定日期、目标太阳时（默认23:00）在当地钟表上的时间；第三项反解参考时目标。极昼/极夜停用第三项，跨日标注日期。日照图显示今天，不随计划日期变化。

默认上海示例坐标。可定位、选城市或手动输入。时区可通过坐标近似查询，也可手动覆盖。选择非默认地区时请同时核对当地实际采用的法定时区，特别是边界和存在多种时间习惯的地区。坐标与设置仅保存到浏览器 localStorage；使用恢复默认可清除。托管访问本身遵循平台策略。

## 文件与依赖

- index.html、style.css、app.mjs：页面与交互（源文件，位于仓库根目录）
- solar.mjs：天文计算与时间换算
- tz.js、tz-LICENSE.txt：来自 @photostructure/tz-lookup 11.7.0
- build.mjs：将以上六个文件复制到 dist/（npm run build）
- server.mjs：无依赖 Node.js 静态服务器
- test.mjs：时区、夏令时、反解、日期变更线、纬度模型与 pvlib 对照测试

https://gml.noaa.gov/grad/solcalc/calcdetails.html
https://gml.noaa.gov/grad/solcalc/solareqns.PDF
https://github.com/photostructure/tz-lookup

注意：秒级显示不等于秒级天文精度；日出日落采用 −0.833° 地平线，不考虑山地遮挡和实际折射。纬度调整不包含旅行适应、个人光照史、睡眠需求等。初始建议与参数均可更改。

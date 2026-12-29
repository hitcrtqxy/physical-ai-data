# 浏览器里的 PushT 仿真与复核

[在浏览器上重新运行 300 个起点](./verify.html) · [回到交互实验](../) · [来源与许可](./NOTICE.txt)

## 运行方式

在项目根目录启动静态服务器，例如 `python -m http.server 8080`。然后打开 `http://localhost:8080/arena/physics/verify.html`。浏览器在本机执行策略与物理仿真。页面读取 300 个初始条件和 36 组拟合系数，在完成每个起点的仿真后，再将全部结果与原来的 Python 评测表对照。

本机复算会逐次调用 `../core.mjs` 的规划器，在每次推动前根据当前位姿重新选点与确定行程。每回合最多 300 步，覆盖率严格大于 95% 即完成。浏览器只复算闭环评测，训练阶段使用过的示范仍由 Python 代码负责处理。终止状态、步数和末步覆盖率能反映最终结果是否一致，不能保证每一步动作都完全相同。

## 接口

```js
import {createEngine} from './engine.mjs'
const simulator = await createEngine()
const initial = simulator.resetRaw([228, 72, 244, 206, 1.9090338102676316])
const state = simulator.step([270, 290])
console.log(initial, state, simulator.contact())
```

- `resetRaw(raw, inertia = 3000)` 接受 Gym 的原始初始化值。先设置位置，再绕质心转动，最后推进 0.01 秒。此顺序会改变 T 形积木局部原点的世界坐标。转动惯量选项在上述初始化完成后生效，默认值与参考实现一致。
- `reset(pose, inertia = 3000)` 直接给出期望观测位姿，先设角度，再设位置。两种重置方式都会清空旧速度和接触缓存。要接着某个运动中的状态推演，需从原始条件重放动作前缀。
- `state()` 与 `step([x, y])` 返回推杆中心的横纵坐标、T 横条上边中点的横纵坐标、T 的角度。平面纵轴向下，角度在 [0, 2π) 内，顺时针为正。传入的动作是推杆的绝对控制目标，不会把积木直接设到这个位置。
- `contact()` 返回本控制步中推杆与 T 的接触点累计个数 `count`、积木与墙接触点累计个数 `wall`、积木表面最后一个推杆接触点 `point`（没有接触时为 null）和推杆施加给积木的合冲量向量 `impulse`。同一持久接触可在多个子步被计入。这些量只用于仿真，不应按真实世界的接触次数、牛顿或毫米解释。
- `velocities()` 返回推杆平移速度、积木质心平移速度和积木角速度。

一个控制步包含十次 0.01 秒的刚体仿真，推杆采用位置比例增益 100、速度阻尼增益 20。保留 Gym-PushT 0.1.8 中的默认阻尼、几何与惯量，包括局部质心 (0,45)、转动惯量 3000 和形状摩擦系数 0。Chipmunk2D 采用双精度，编译时关闭浮点乘加融合。每次 `createEngine()` 创建独立的 WebAssembly 实例。

## 重新构建

用 Python 3.12 在本目录执行以下命令。脚本从 PyPI 下载 Pymunk 6.11.1 源码并检查 SHA-256，提取同一份 Chipmunk2D 代码编译为 WebAssembly。也可以把本地的 `pymunk-6.11.1.tar.gz` 作为第一个参数传入。输出将写入当前目录的 engine.wasm。

```sh
python -m pip install ziglang==0.14.1
python build.py
```

本次 Linux x86-64 构建的 SHA-256 为 `dea27fc0b52bb829d07e780c5b45bda2c53e18357682d20348e78fd38a6f7ecb`，文件大小 80,295 字节。使用同一 Zig 版本在独立临时目录重新构建，字节逐一相同。

## 验证仿真器移植

请保留仓库相对目录。使用 Node.js 22 或更新版本，并按 [策略实验室](../../push/#methods) 的依赖配置 Python 3.12。进入项目的 push 目录，准备好原始 PushT 示范数据，再运行下列命令。

```sh
python -c "from experiment import download; download()"
python ../arena/physics/verify.py > local-verification.json
```

下载步骤从 Diffusion Policy 项目获取示范并解压，已有解压数据时可以跳过。生成 300 个 Gym 原始初始条件的代码也在 verify.py 中，可用 `python ../arena/physics/verify.py --starts` 重建 starts.json。

核查过程把 Python 策略发给 Gym-PushT 的动作按完全相同的顺序传给 Node.js 中的 WebAssembly 实例。两个仿真器每一次控制结束后都输出自己的状态和接触量。两端采用相同版本的物理内核，验证目标是 C 接口、初始化和控制子步的移植精度。此固定动作验证与页面上独立规划的闭环复算分开统计。

原始结果见 [verification.json](./verification.json)。每个键是转动惯量。标准 3000 使用 5000–5299 全部起点，另外五档分别使用 5000–5011。共 360 个回合、38,320 控制步，其中有推杆接触的 6,900 步，有墙接触的 328 步。接触计数全部一致。推杆或积木原点的最大平面距离差为 4.02×10⁻¹³，最大角度差为 6.22×10⁻¹⁵ 弧度，最大合冲量向量差为 1.67×10⁻¹¹ 以内。结果限定于这些输入、版本和平台，不代表任意情况下的精度，也未验证真实设备。

| 字段 | 含义 |
| --- | --- |
| runs，steps | 回合数与控制步数 |
| initMax | 初始化五个分量的最大绝对差 |
| worstError，worst | 最大平面距离差及其起点编号、控制步 |
| p99 | 各步平面距离差按升序排列，取零起始索引 floor(0.99 × 步数) |
| maxAngle | 最大环绕角差，单位为弧度 |
| ctDiff | 接触计数不一致的控制步数 |
| pusherSteps，wallSteps | 有推杆接触或墙接触的控制步数，两者可以重合 |
| peakImpulseError，peakPointError | 推杆对积木的合冲量向量差及最后接触点位置差的最大模长 |

const fs = require('fs');
const path = require('path');

// 读取 CSV 文件
const csvFile = path.join(__dirname, 'point.xlsx - Sheet1.csv');
const content = fs.readFileSync(csvFile, 'utf-8');

const rows = content.split('\n');
const headers = rows[0].split(',');

const tags = rows.slice(1).map(row => {
    const cols = row.split(',');
    if (cols.length < headers.length) return null;

    // 这里的索引 [0, 1, 2, 3, 4] 请根据你 CSV 的实际列顺序调整
    return {
        tag: cols[0].trim(),         // 通道号 (例如: 101)
        name: cols[1].trim(),        // 位号名称 (例如: PT-101)
        description: cols[2].trim(), // 描述 (例如: 调压器出口压力)
        unit: cols[3].trim(),        // 单位 (例如: MPa)
        type: cols[4].trim()         // 类型 (例如: AI 或 DI)
    };
}).filter(t => t !== null);

// 保存为 tags.json
fs.writeFileSync('./data/tags.json', JSON.stringify(tags, null, 2));
console.log('Successfully generated tags.json with ' + tags.length + ' points.');
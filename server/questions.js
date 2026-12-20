// SERVER-ONLY question bank. Correct line sequences must never be sent to browsers.
// free: [[from,to,pre?]] = positions whose lines may appear in any order (pre = [[a,b]] means canonical line a before b).
// alts: each entry is a list of [i,j] swaps giving an alternative valid ordering.
const L=s=>s.replace(/^\n/,'').replace(/\n$/,'').split('\n');
export const GAME_SECONDS=45*60; // one shared clock for all ten questions
export const TIERS=[{name:'Easy',points:10},{name:'Medium',points:20},{name:'Hard',points:30},{name:'Very Hard',points:40},{name:'Hardest (Final Boss)',points:50}];
const Q=(id,tier,lang,title,statement,input,output,lines,x={})=>({id,tier,lang,title,statement,input,output,lines:L(lines),free:x.free||[],alts:x.alts||[]});
export const SETS={
A:[
Q('A1',0,'Python','The Digit Reverser','Reverse an integer without converting it into a string.','4826','6284',`
n = 4826
rev = 0
while n > 0:
    rev = rev * 10 + n % 10
    n = n // 10
print(rev)`,{free:[[0,2]]}),
Q('A2',0,'Java','The Hidden Maximum','Find the second-largest distinct element in an array without sorting it.','[12, 45, 7, 45, 30, 18]','30',`
int[] arr = {12, 45, 7, 45, 30, 18};
int first = Integer.MIN_VALUE;
int second = Integer.MIN_VALUE;
for (int x : arr) {
    if (x > first) {
        second = first;
        first = x;
    } else if (x > second && x < first) {
        second = x;
    }
}
System.out.println(second);`,{free:[[0,3]]}),
Q('A3',0,'Python','The Perfect Number Trap','Determine whether a number is equal to the sum of its positive proper divisors.','28','Perfect Number',`
n = 28
total = 0
for i in range(1, n):
    if n % i == 0:
        total += i
if total == n:
    print("Perfect Number")
else:
    print("Not Perfect")`,{free:[[0,2]]}),
Q('A4',1,'Java','The Consecutive Streak','Find the length of the longest continuous increasing sequence in an array.','[2, 4, 5, 6, 3, 4, 5, 8]','3',`
int[] a = {2, 4, 5, 6, 3, 4, 5, 8};
int best = 1;
int run = 1;
for (int i = 1; i < a.length; i++) {
    if (a[i] == a[i - 1] + 1) {
        run++;
    } else {
        run = 1;
    }
    best = Math.max(best, run);
}
System.out.println(best);`,{free:[[0,3]]}),
Q('A5',1,'Python','The Binary Mystery','Count the set bits (1s) in the binary representation of a positive integer without using built-in binary conversion.','29','4',`
n = 29
count = 0
while n > 0:
    count += n & 1
    n >>= 1
print(count)`,{free:[[0,2]]}),
Q('A6',1,'Java','The Missing Element','An array contains distinct numbers from 1 to N with one number missing. Find the missing number.','N = 6; [1, 2, 4, 5, 6]','3',`
int[] a = {1, 2, 4, 5, 6};
int n = a.length + 1;
int total = n * (n + 1) / 2;
for (int x : a) {
    total -= x;
}
System.out.println(total);`),
Q('A7',2,'Java','The Balanced Brackets','Check whether a string containing (), {} and [] has correctly balanced brackets.','{[()]}','Balanced',`
String s = "{[()]}";
Deque<Character> st = new ArrayDeque<>();
boolean ok = true;
for (char c : s.toCharArray()) {
    if (c == '(' || c == '{' || c == '[') {
        st.push(c);
    } else if (st.isEmpty()) {
        ok = false;
        break;
    } else {
        char t = st.pop();
        if ((c == ')' && t != '(') || (c == '}' && t != '{') || (c == ']' && t != '[')) {
            ok = false;
            break;
        }
    }
}
if (!st.isEmpty()) {
    ok = false;
}
System.out.println(ok ? "Balanced" : "Not Balanced");`,{free:[[0,3]]}),
Q('A8',2,'Python','The Subarray Hunter','Find the maximum sum of a contiguous subarray. The solution must also handle arrays containing only negative values.','[-2, 1, -3, 4, -1, 2, 1, -5, 4]','6',`
nums = [-2, 1, -3, 4, -1, 2, 1, -5, 4]
best = nums[0]
cur = nums[0]
for x in nums[1:]:
    cur = max(x, cur + x)
    best = max(best, cur)
print(best)`,{free:[[0,3,[[0,1],[0,2]]]]}),
Q('A9',3,'Java','The Rotated Search','Search for a target in a rotated sorted array in O(log N) time. Return its zero-based index.','Array: [4, 5, 6, 7, 0, 1, 2]; target: 0','4',`
int[] a = {4, 5, 6, 7, 0, 1, 2};
int target = 0;
int lo = 0, hi = a.length - 1;
int ans = -1;
while (lo <= hi) {
    int mid = (lo + hi) / 2;
    if (a[mid] == target) {
        ans = mid;
        break;
    }
    if (a[lo] <= a[mid]) {
        if (a[lo] <= target && target < a[mid]) {
            hi = mid - 1;
        } else {
            lo = mid + 1;
        }
    } else {
        if (a[mid] < target && target <= a[hi]) {
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }
}
System.out.println(ans);`,{free:[[0,4,[[0,2]]]]}),
Q('A10',4,'Java','The Maximum Profit Challenge','Find the maximum stock-trading profit using at most two transactions. You must sell before buying again and cannot hold multiple stocks simultaneously.','[3, 3, 5, 0, 0, 3, 1, 4]','6',`
int[] p = {3, 3, 5, 0, 0, 3, 1, 4};
int b1 = Integer.MIN_VALUE, b2 = Integer.MIN_VALUE;
int s1 = 0, s2 = 0;
for (int x : p) {
    b1 = Math.max(b1, -x);
    s1 = Math.max(s1, b1 + x);
    b2 = Math.max(b2, s1 - x);
    s2 = Math.max(s2, b2 + x);
}
System.out.println(s2);`,{free:[[0,3]],alts:[[[4,7],[5,6]]]}),
],
B:[
Q('B1',0,'Java','The Digit Sum','Find the sum of all digits in a given integer.','5832','18',`
int n = 5832;
int sum = 0;
while (n > 0) {
    sum += n % 10;
    n /= 10;
}
System.out.println(sum);`,{free:[[0,2]]}),
Q('B2',0,'Python','The First Duplicate','Find the first value that appears for a second time while scanning the array from left to right.','[4, 2, 7, 2, 5, 4]','2',`
arr = [4, 2, 7, 2, 5, 4]
seen = set()
for x in arr:
    if x in seen:
        print(x)
        break
    seen.add(x)`,{free:[[0,2]]}),
Q('B3',0,'Java','The Armstrong Test','Determine whether a three-digit number is an Armstrong number.','153','Armstrong Number',`
int n = 153;
int temp = n;
int sum = 0;
while (temp > 0) {
    int d = temp % 10;
    sum += d * d * d;
    temp /= 10;
}
System.out.println(sum == n ? "Armstrong Number" : "Not Armstrong Number");`,{free:[[0,3,[[0,1]]]]}),
Q('B4',1,'Python','The Consecutive Sequence','Find the length of the longest sequence of consecutive integer values in an unsorted array. The values need not be adjacent in the array.','[100, 4, 200, 1, 3, 2]','4',`
nums = [100, 4, 200, 1, 3, 2]
s = set(nums)
best = 0
for x in s:
    if x - 1 not in s:
        y = x
        while y + 1 in s:
            y += 1
        best = max(best, y - x + 1)
print(best)`,{free:[[0,3,[[0,1]]]]}),
Q('B5',1,'Java','The Zero Shift','Move all zeros to the end of an array while preserving the relative order of non-zero elements.','[0, 1, 0, 3, 12]','[1, 3, 12, 0, 0]',`
int[] a = {0, 1, 0, 3, 12};
int pos = 0;
for (int x : a) {
    if (x != 0) {
        a[pos++] = x;
    }
}
while (pos < a.length) {
    a[pos++] = 0;
}
System.out.println(Arrays.toString(a));`,{free:[[0,2]]}),
Q('B6',1,'Python','The Target Pair','Find a pair of elements whose sum equals a given target. Return the pair of values.','Array: [2, 7, 11, 15]; target: 9','[2, 7]',`
nums = [2, 7, 11, 15]
target = 9
seen = set()
for x in nums:
    if target - x in seen:
        print([target - x, x])
        break
    seen.add(x)`,{free:[[0,3]]}),
Q('B7',2,'Python','The Rising Subsequence','Find the length of the longest strictly increasing subsequence. Elements do not need to be adjacent.','[10, 9, 2, 5, 3, 7, 101, 18]','4',`
nums = [10, 9, 2, 5, 3, 7, 101, 18]
dp = [1] * len(nums)
for i in range(len(nums)):
    for j in range(i):
        if nums[j] < nums[i]:
            dp[i] = max(dp[i], dp[j] + 1)
print(max(dp))`),
Q('B8',2,'Java','The Coin Challenge','Find the minimum number of coins needed to make an amount, given unlimited coins of each denomination.','Coins: [1, 2, 5]; amount: 11','3',`
int[] coins = {1, 2, 5};
int amount = 11;
int[] dp = new int[amount + 1];
Arrays.fill(dp, amount + 1);
dp[0] = 0;
for (int i = 1; i <= amount; i++) {
    for (int c : coins) {
        if (c <= i) {
            dp[i] = Math.min(dp[i], dp[i - c] + 1);
        }
    }
}
System.out.println(dp[amount] > amount ? -1 : dp[amount]);`,{free:[[0,5,[[1,2],[2,3],[3,4]]]]}),
Q('B9',3,'Java','The Shortest Route','Given the following unweighted, undirected graph, find the shortest distance from source vertex 0 to every reachable vertex using breadth-first search. List distances in vertex order 0, 1, 2, 3, 4, 5.','Edges: (0,1), (0,2), (1,3), (2,3), (3,4), (4,5); source: 0','[0, 1, 1, 2, 3, 4]',`
int[][] edges = {{0, 1}, {0, 2}, {1, 3}, {2, 3}, {3, 4}, {4, 5}};
int[] dist = {-1, -1, -1, -1, -1, -1};
Queue<Integer> q = new LinkedList<>();
dist[0] = 0;
q.add(0);
while (!q.isEmpty()) {
    int u = q.poll();
    for (int[] e : edges) {
        int v = e[0] == u ? e[1] : (e[1] == u ? e[0] : -1);
        if (v != -1 && dist[v] == -1) {
            dist[v] = dist[u] + 1;
            q.add(v);
        }
    }
}
System.out.println(Arrays.toString(dist));`,{free:[[0,5,[[1,3],[2,4]]]],alts:[[[10,11]]]}),
Q('B10',4,'Python','The String Transformation','Find the minimum number of single-character insertions, deletions and replacements needed to convert one string into another.','horse -> ros','3',`
a = "horse"
b = "ros"
dp = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
for i in range(len(a) + 1):
    dp[i][0] = i
for j in range(len(b) + 1):
    dp[0][j] = j
for i in range(1, len(a) + 1):
    for j in range(1, len(b) + 1):
        if a[i - 1] == b[j - 1]:
            dp[i][j] = dp[i - 1][j - 1]
        else:
            dp[i][j] = 1 + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])
print(dp[len(a)][len(b)])`,{free:[[0,2]],alts:[[[3,5],[4,6]]]}),
],
C:[
Q('C1',0,'Python','The Greatest Common Divisor','Find the GCD of two positive integers without using built-in GCD functions.','48, 18','6',`
a = 48
b = 18
while b != 0:
    a, b = b, a % b
print(a)`,{free:[[0,2]]}),
Q('C2',0,'Java','The Rotation Code','Rotate an array to the right by K positions.','Array: [1, 2, 3, 4, 5]; K = 2','[4, 5, 1, 2, 3]',`
int[] a = {1, 2, 3, 4, 5};
int k = 2;
int n = a.length;
int[] r = new int[n];
for (int i = 0; i < n; i++) {
    r[(i + k) % n] = a[i];
}
System.out.println(Arrays.toString(r));`,{free:[[0,4,[[0,2],[2,3]]]]}),
Q('C3',0,'Python','The Palindrome Check','Check whether a string is a palindrome without using reverse shortcuts or built-in reversal.','madam','Palindrome',`
s = "madam"
i = 0
j = len(s) - 1
ok = True
while i < j:
    if s[i] != s[j]:
        ok = False
        break
    i += 1
    j -= 1
print("Palindrome" if ok else "Not Palindrome")`,{free:[[0,4,[[0,2]]]],alts:[[[8,9]]]}),
Q('C4',1,'Java','The Majority Element','Find the element that occurs more than N/2 times. Assume such an element exists.','[2, 2, 1, 1, 1, 2, 2]','2',`
int[] a = {2, 2, 1, 1, 1, 2, 2};
int cand = 0;
int cnt = 0;
for (int x : a) {
    if (cnt == 0) {
        cand = x;
    }
    cnt += (x == cand) ? 1 : -1;
}
System.out.println(cand);`,{free:[[0,3]]}),
Q('C5',1,'Python','The Common Elements','Find the distinct elements common to two arrays.','Arrays: [1, 2, 2, 3] and [2, 2, 4]','[2]',`
a = [1, 2, 2, 3]
b = [2, 2, 4]
print(sorted(set(a) & set(b)))`,{free:[[0,2]]}),
Q('C6',1,'Java','The Equilibrium Index','Find an index where the sum of elements strictly to its left equals the sum strictly to its right. Return the first such index.','[1, 3, 5, 2, 2]','2',`
int[] a = {1, 3, 5, 2, 2};
int total = 0;
int left = 0;
int ans = -1;
for (int x : a) {
    total += x;
}
for (int i = 0; i < a.length; i++) {
    if (left == total - left - a[i]) {
        ans = i;
        break;
    }
    left += a[i];
}
System.out.println(ans);`,{free:[[0,4]]}),
Q('C7',2,'Java','The Histogram Challenge','Find the area of the largest rectangle that can be formed in a histogram.','[2, 1, 5, 6, 2, 3]','10',`
int[] h = {2, 1, 5, 6, 2, 3};
Deque<Integer> st = new ArrayDeque<>();
int best = 0;
for (int i = 0; i <= h.length; i++) {
    int cur = (i == h.length) ? 0 : h[i];
    while (!st.isEmpty() && h[st.peek()] > cur) {
        int height = h[st.pop()];
        int left = st.isEmpty() ? -1 : st.peek();
        best = Math.max(best, height * (i - left - 1));
    }
    st.push(i);
}
System.out.println(best);`,{free:[[0,3]]}),
Q('C8',2,'Python','The Three-Number Sum','Find all unique triplets whose sum is zero. Do not return duplicate triplets.','[-1, 0, 1, 2, -1, -4]','[[-1, -1, 2], [-1, 0, 1]]',`
nums = sorted([-1, 0, 1, 2, -1, -4])
res = []
for i in range(len(nums) - 2):
    if i > 0 and nums[i] == nums[i - 1]:
        continue
    l, r = i + 1, len(nums) - 1
    while l < r:
        s = nums[i] + nums[l] + nums[r]
        if s < 0:
            l += 1
        elif s > 0:
            r -= 1
        else:
            res.append([nums[i], nums[l], nums[r]])
            l += 1
            r -= 1
            while l < r and nums[l] == nums[l - 1]:
                l += 1
print(res)`,{free:[[0,2]],alts:[[[14,15]]]}),
Q('C9',3,'Java','The Median Merge','Find the median of two sorted arrays in O(log(m+n)) time without fully merging them.','Arrays: [1, 3] and [2]','2.0',`
int[] a = {1, 3};
int[] b = {2};
int[] x = a.length <= b.length ? a : b;
int[] y = a.length <= b.length ? b : a;
int m = x.length, n = y.length;
int lo = 0, hi = m;
double ans = 0;
while (lo <= hi) {
    int i = (lo + hi) / 2;
    int j = (m + n + 1) / 2 - i;
    int xl = i == 0 ? Integer.MIN_VALUE : x[i - 1];
    int xr = i == m ? Integer.MAX_VALUE : x[i];
    int yl = j == 0 ? Integer.MIN_VALUE : y[j - 1];
    int yr = j == n ? Integer.MAX_VALUE : y[j];
    if (xl <= yr && yl <= xr) {
        if ((m + n) % 2 == 1) {
            ans = Math.max(xl, yl);
        } else {
            ans = (Math.max(xl, yl) + Math.min(xr, yr)) / 2.0;
        }
        break;
    } else if (xl > yr) {
        hi = i - 1;
    } else {
        lo = i + 1;
    }
}
System.out.println(ans);`,{free:[[0,7,[[0,2],[1,2],[0,3],[1,3],[2,4],[3,4],[4,5]]],[10,14]]}),
Q('C10',4,'Java','The Minimum-Cost Path','Find the minimum sum path from the top-left to the bottom-right of a matrix. You may move only right or down.','[[1, 3, 1], [1, 5, 1], [4, 2, 1]]','7',`
int[][] g = {{1, 3, 1}, {1, 5, 1}, {4, 2, 1}};
int r = g.length;
int c = g[0].length;
for (int i = 0; i < r; i++) {
    for (int j = 0; j < c; j++) {
        if (i == 0 && j == 0) {
            continue;
        }
        int up = i > 0 ? g[i - 1][j] : Integer.MAX_VALUE;
        int left = j > 0 ? g[i][j - 1] : Integer.MAX_VALUE;
        g[i][j] += Math.min(up, left);
    }
}
System.out.println(g[r - 1][c - 1]);`,{free:[[1,3],[8,10]]}),
]};

// ---- answer checking (shared by server and tests)
export function sequences(q){
  const out=[q.lines.slice()];
  for(const sw of q.alts){const s=q.lines.slice();for(const[i,j]of sw)[s[i],s[j]]=[s[j],s[i]];out.push(s)}
  return out;
}
export function check(sub,q){
  if(!Array.isArray(sub)||sub.length!==q.lines.length)return false;
  return sequences(q).some(c=>{
    const inSeg=new Set();
    for(const [f,t] of q.free)for(let i=f;i<t;i++)inSeg.add(i);
    for(let i=0;i<c.length;i++)if(!inSeg.has(i)&&sub[i]!==c[i])return false;
    return q.free.every(([f,t,pre=[]])=>{
      const A=sub.slice(f,t),B=c.slice(f,t);
      if(A.slice().sort().join('\n')!==B.slice().sort().join('\n'))return false;
      const used={},pos={};
      A.forEach((tx,k)=>{const n=used[tx]=(used[tx]??-1)+1;let cnt=-1;for(let i=0;i<B.length;i++)if(B[i]===tx&&++cnt===n){pos[f+i]=k;break}});
      return pre.every(([a,b])=>pos[a]<pos[b]);
    });
  });
}
